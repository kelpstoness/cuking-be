import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

vi.mock('../../src/config/database.js', () => ({
  db: {
    raw: vi.fn().mockResolvedValue([1]),
    destroy: vi.fn(),
  },
  checkDbConnection: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/config/redis.js', () => ({
  redis: {
    status: 'ready',
    ping: vi.fn().mockResolvedValue('PONG'),
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    del: vi.fn().mockResolvedValue(1),
    ttl: vi.fn().mockResolvedValue(-2),
    scan: vi.fn().mockResolvedValue(['0', []]),
    call: vi.fn().mockResolvedValue([1, 1]),
    quit: vi.fn(),
  },
  checkRedisConnection: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/repositories/user.repository.js');
vi.mock('../../src/repositories/reservation.repository.js');
vi.mock('../../src/repositories/feedback.repository.js');
vi.mock('../../src/repositories/siteSetting.repository.js');
vi.mock('../../src/utils/mailer.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    sendReservationEmail: vi.fn().mockResolvedValue(true),
  };
});

import { env } from '../../src/config/env.js';
import { UserRepository } from '../../src/repositories/user.repository.js';
import { ReservationRepository } from '../../src/repositories/reservation.repository.js';
import { FeedbackRepository } from '../../src/repositories/feedback.repository.js';
import { SiteSettingRepository } from '../../src/repositories/siteSetting.repository.js';
import { sendReservationEmail } from '../../src/utils/mailer.js';
import { AuthService } from '../../src/services/auth.service.js';
import app from '../../src/app.js';

describe('Reservations & Feedbacks Integration Tests', () => {
  const sampleId = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';

  const adminToken = AuthService.generateToken({
    id: 'admin-uuid-1',
    email: 'admin@catcafe.com',
    role: 'admin',
  });

  const userToken = AuthService.generateToken({
    id: 'user-uuid-1',
    email: 'user@catcafe.com',
    role: 'user',
  });

  let originalSentimentBaseUrl;
  let originalSentimentApiKey;
  let originalSentimentApiKeyHeader;

  beforeEach(() => {
    vi.clearAllMocks();
    originalSentimentBaseUrl = env.SENTIMENT.BASE_URL;
    originalSentimentApiKey = env.SENTIMENT.API_KEY;
    originalSentimentApiKeyHeader = env.SENTIMENT.API_KEY_HEADER;
    env.SENTIMENT.BASE_URL = '';
    env.SENTIMENT.API_KEY = '';
    env.SENTIMENT.API_KEY_HEADER = 'X-API-Key';
  });

  afterEach(() => {
    env.SENTIMENT.BASE_URL = originalSentimentBaseUrl;
    env.SENTIMENT.API_KEY = originalSentimentApiKey;
    env.SENTIMENT.API_KEY_HEADER = originalSentimentApiKeyHeader;
    vi.restoreAllMocks();
  });

  describe('Reservations (/api/v1/reservations)', () => {
    it('POST /api/v1/reservations should allow Guest booking without login (user_id: null) and return WA link', async () => {
      ReservationRepository.findByCode.mockResolvedValueOnce(null);
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        whatsapp_number: '6281234567890',
      });
      ReservationRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const res = await request(app).post('/api/v1/reservations').send({
        customer_name: 'Nadia Putri',
        whatsapp_number: '081299887766',
        reservation_date: '2026-12-01',
        reservation_time: '14:00',
        guest_count: 3,
        table_area: 'Catroom Area',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user_id).toBeNull();
      expect(res.body.data.reservation_time).toBe('14:00');
      expect(res.body.data.reservation_code).toMatch(/^RSV-\d{4}-[A-F0-9]{8}$/);
      expect(res.body.data.whatsapp_confirmation_url).toContain('https://wa.me/6281234567890');
      expect(decodeURIComponent(res.body.data.whatsapp_confirmation_url)).toContain('14:00 WIB');
    });

    it('POST /api/v1/reservations should attach user_id when user is logged in', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        full_name: 'John Doe',
        email: 'user@catcafe.com',
        role: 'user',
      });
      ReservationRepository.findByCode.mockResolvedValueOnce(null);
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        whatsapp_number: '6281234567890',
      });
      ReservationRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const res = await request(app)
        .post('/api/v1/reservations')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          customer_name: 'John Doe',
          whatsapp_number: '081233445566',
          reservation_date: '2026-12-05',
          reservation_time: '16:00',
          guest_count: 2,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.user_id).toBe('user-uuid-1');
    });

    it('GET /api/v1/reservations/code/:code should return redacted booking detail without PII publicly', async () => {
      ReservationRepository.findByCode.mockResolvedValueOnce({
        id: sampleId,
        reservation_code: 'RSV-2026-A1B2C3D4',
        customer_name: 'Nadia Putri',
        whatsapp_number: '081299887766',
        customer_email: 'nadia@example.com',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 3,
        table_area: 'Catroom Area',
        table_number: 'Meja 04',
        special_requests: 'Dekat jendela',
        admin_notes: 'Catatan internal',
        status: 'Menunggu Konfirmasi',
      });

      const res = await request(app).get('/api/v1/reservations/code/RSV-2026-A1B2C3D4');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        reservation_code: 'RSV-2026-A1B2C3D4',
        customer_name: 'Nadia P.',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 3,
        table_area: 'Catroom Area',
        table_number: 'Meja 04',
        status: 'Menunggu Konfirmasi',
      });
      expect(res.body.data.whatsapp_number).toBeUndefined();
      expect(res.body.data.customer_email).toBeUndefined();
      expect(res.body.data.special_requests).toBeUndefined();
      expect(res.body.data.admin_notes).toBeUndefined();
    });

    it('PUT /api/v1/reservations/:id should confirm table reservation for Admin', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        full_name: 'Admin Bilik Kucing',
        email: 'admin@catcafe.com',
        role: 'admin',
      });
      ReservationRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        status: 'Menunggu Konfirmasi',
        confirmed_at: null,
      });
      ReservationRepository.update.mockResolvedValueOnce({
        id: sampleId,
        status: 'Dikonfirmasi',
        table_number: 'Meja 04',
        confirmed_by: 'admin-uuid-1',
      });

      const res = await request(app)
        .put(`/api/v1/reservations/${sampleId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'Dikonfirmasi',
          table_number: 'Meja 04',
          admin_notes: 'Konfirmasi via WA selesai',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('Dikonfirmasi');
      expect(res.body.data.table_number).toBe('Meja 04');
    });

    it('POST /api/v1/reservations should enforce dynamic cat_area_max_guests only for Cat Area bookings', async () => {
      // Exceeds max (6) in Catroom Area -> 422 CAT_AREA_MAX_GUESTS_EXCEEDED
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        whatsapp_number: '6281234567890',
        cat_area_max_guests: 6,
      });

      const exceededRes = await request(app).post('/api/v1/reservations').send({
        customer_name: 'Rombongan Besar',
        whatsapp_number: '081299887766',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 8,
        table_area: 'Catroom Area',
      });

      expect(exceededRes.status).toBe(422);
      expect(exceededRes.body.code).toBe('CAT_AREA_MAX_GUESTS_EXCEEDED');
      expect(exceededRes.body.errors).toEqual({
        max_guests: 6,
        table_area: 'Catroom Area',
      });
      expect(ReservationRepository.create).not.toHaveBeenCalled();

      // Within max (6) in Catroom Area -> 201
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        whatsapp_number: '6281234567890',
        cat_area_max_guests: 6,
      });
      ReservationRepository.findByCode.mockResolvedValueOnce(null);
      ReservationRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const okCatRes = await request(app).post('/api/v1/reservations').send({
        customer_name: 'Grup Pas',
        whatsapp_number: '081299887766',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 6,
        table_area: 'Catroom Area',
      });
      expect(okCatRes.status).toBe(201);

      // Exceeds Cat Area max (6) in Indoor -> 201 allowed
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        whatsapp_number: '6281234567890',
        cat_area_max_guests: 6,
      });
      ReservationRepository.findByCode.mockResolvedValueOnce(null);
      ReservationRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const okIndoorRes = await request(app).post('/api/v1/reservations').send({
        customer_name: 'Rombongan Indoor',
        whatsapp_number: '081299887766',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 10,
        table_area: 'Indoor',
      });
      expect(okIndoorRes.status).toBe(201);
    });

    it('POST /api/v1/reservations should dispatch created email when customer_email is provided (even if SMTP fails)', async () => {
      ReservationRepository.findByCode.mockResolvedValueOnce(null);
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        whatsapp_number: '6281234567890',
      });
      ReservationRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));
      sendReservationEmail.mockRejectedValueOnce(new Error('SMTP timeout'));

      const res = await request(app).post('/api/v1/reservations').send({
        customer_name: 'Nadia Putri',
        whatsapp_number: '081299887766',
        customer_email: 'nadia@example.com',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 2,
      });

      expect(res.status).toBe(201);
      expect(sendReservationEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'nadia@example.com',
          event: 'created',
        })
      );
    });

    it('PUT /api/v1/reservations/:id should dispatch confirmed email when status changes to Dikonfirmasi', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        full_name: 'Admin Bilik Kucing',
        email: 'admin@catcafe.com',
        role: 'admin',
      });
      ReservationRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        reservation_code: 'RSV-2026-C001',
        customer_name: 'Nadia Putri',
        customer_email: 'nadia@example.com',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 2,
        status: 'Menunggu Konfirmasi',
        confirmed_at: null,
      });
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        whatsapp_number: '6281234567890',
        address: 'Jl. Kucing Bahagia No. 12, Bandung',
        google_maps_url: 'https://maps.google.com/?q=Bilik+Kucing',
        opening_hours: '10:00 - 21:00 WIB',
        email_contact: 'halo@bilikkucing.com',
      });
      ReservationRepository.update.mockResolvedValueOnce({
        id: sampleId,
        status: 'Dikonfirmasi',
        table_number: 'Meja 04',
        confirmed_by: 'admin-uuid-1',
      });

      const res = await request(app)
        .put(`/api/v1/reservations/${sampleId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'Dikonfirmasi',
          table_number: 'Meja 04',
        });

      expect(res.status).toBe(200);
      expect(sendReservationEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'nadia@example.com',
          event: 'confirmed',
          supportEmail: 'halo@bilikkucing.com',
          cafeInfo: {
            address: 'Jl. Kucing Bahagia No. 12, Bandung',
            googleMapsUrl: 'https://maps.google.com/?q=Bilik+Kucing',
            openingHours: '10:00 - 21:00 WIB',
          },
        })
      );
      const emailCall = sendReservationEmail.mock.calls.at(-1)[0];
      expect(decodeURIComponent(emailCall.whatsappUrl)).toContain('penyesuaian jadwal');
      expect(decodeURIComponent(emailCall.whatsappUrl)).not.toContain('Saya ingin konfirmasi');
    });

    it('POST /api/v1/reservations should reject invalid reservation_time (422) and normalize HH:mm:ss', async () => {
      for (const badTime of ['14:00 WIB', '25:99', '']) {
        const badRes = await request(app).post('/api/v1/reservations').send({
          customer_name: 'Nadia Putri',
          whatsapp_number: '081299887766',
          reservation_date: '2026-12-01',
          reservation_time: badTime,
        });
        expect(badRes.status).toBe(422);
      }

      ReservationRepository.findByCode.mockResolvedValueOnce(null);
      SiteSettingRepository.getFirst.mockResolvedValueOnce({ whatsapp_number: '6281234567890' });
      ReservationRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const okRes = await request(app).post('/api/v1/reservations').send({
        customer_name: 'Nadia Putri',
        whatsapp_number: '081299887766',
        reservation_date: '2026-12-01',
        reservation_time: '15:30:00',
      });
      expect(okRes.status).toBe(201);
      expect(okRes.body.data.reservation_time).toBe('15:30');
    });

    it('PATCH /api/v1/reservations/:id/cancel should allow owner cancel (200), block others (403), and reject Selesai (400)', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        email: 'user@catcafe.com',
        role: 'user',
      });
      ReservationRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        user_id: 'user-uuid-1',
        status: 'Menunggu Konfirmasi',
      });
      ReservationRepository.update.mockResolvedValueOnce({
        id: sampleId,
        user_id: 'user-uuid-1',
        status: 'Dibatalkan',
      });

      const okRes = await request(app)
        .patch(`/api/v1/reservations/${sampleId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(okRes.status).toBe(200);
      expect(okRes.body.data.status).toBe('Dibatalkan');

      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        email: 'user@catcafe.com',
        role: 'user',
      });
      ReservationRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        user_id: 'other-user-uuid',
        status: 'Menunggu Konfirmasi',
      });
      const forbiddenRes = await request(app)
        .patch(`/api/v1/reservations/${sampleId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(forbiddenRes.status).toBe(403);

      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        email: 'user@catcafe.com',
        role: 'user',
      });
      ReservationRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        user_id: 'user-uuid-1',
        status: 'Selesai',
      });
      const completedRes = await request(app)
        .patch(`/api/v1/reservations/${sampleId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(completedRes.status).toBe(400);
    });

    it('POST /api/v1/reservations should return null WA URL when site_settings.whatsapp_number is missing, and use formatted date + Kode Reservasi when set', async () => {
      ReservationRepository.findByCode.mockResolvedValueOnce(null);
      SiteSettingRepository.getFirst.mockResolvedValueOnce({ whatsapp_number: '' });
      ReservationRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const noWaRes = await request(app).post('/api/v1/reservations').send({
        customer_name: 'Nadia Putri',
        whatsapp_number: '081299887766',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 2,
      });

      expect(noWaRes.status).toBe(201);
      expect(noWaRes.body.data.whatsapp_confirmation_url).toBeNull();

      ReservationRepository.findByCode.mockResolvedValueOnce(null);
      SiteSettingRepository.getFirst.mockResolvedValueOnce({ whatsapp_number: '081234567890' });
      ReservationRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const okRes = await request(app).post('/api/v1/reservations').send({
        customer_name: 'Nadia Putri',
        whatsapp_number: '081299887766',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 2,
      });

      expect(okRes.status).toBe(201);
      const decodedWa = decodeURIComponent(okRes.body.data.whatsapp_confirmation_url);
      expect(decodedWa).toContain('Kode Reservasi:');
      expect(decodedWa).toContain('Minggu, 20 Desember 2026');
    });

    it('PATCH /api/v1/reservations/:id/cancel should dispatch cancelled email with cancelledBy: user when customer_email exists', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        email: 'user@catcafe.com',
        role: 'user',
      });
      ReservationRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        user_id: 'user-uuid-1',
        reservation_code: 'RSV-2026-U001',
        customer_name: 'John Doe',
        customer_email: 'user@catcafe.com',
        reservation_date: '2026-12-20',
        reservation_time: '14:00',
        guest_count: 2,
        admin_notes: 'Catatan lama admin.',
        status: 'Dikonfirmasi',
      });
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        whatsapp_number: '6281234567890',
        email_contact: 'halo@bilikkucing.com',
      });
      ReservationRepository.update.mockResolvedValueOnce({
        id: sampleId,
        user_id: 'user-uuid-1',
        status: 'Dibatalkan',
      });

      const res = await request(app)
        .patch(`/api/v1/reservations/${sampleId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(sendReservationEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'user@catcafe.com',
          event: 'cancelled',
          cancelledBy: 'user',
        })
      );
    });
  });

  describe('Feedbacks (/api/v1/feedbacks)', () => {
    it('POST /api/v1/feedbacks should fall back to rating sentiment when SENTIMENT AI is unset or unreachable', async () => {
      FeedbackRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const res = await request(app).post('/api/v1/feedbacks').send({
        customer_name: 'Rina Wijaya',
        rating: 5,
        comment: 'Kafe bersih dan kucingnya sangat ramah!',
      });

      expect(res.status).toBe(201);
      expect(res.body.data.user_id).toBeNull();
      expect(res.body.data.sentiment_label).toBe('Positif');
      expect(res.body.data.sentiment_analysis.source).toBe('rating_fallback');
    });

    it('POST /api/v1/feedbacks should allow empty or omitted comment and skip AI call; analyze should return 400 if empty', async () => {
      env.SENTIMENT.BASE_URL = 'https://artixz20-fundtest.hf.space';
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      FeedbackRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const createRes = await request(app).post('/api/v1/feedbacks').send({
        customer_name: 'Tamu Cepat',
        rating: 5,
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.comment).toBe('');
      expect(createRes.body.data.sentiment_label).toBe('Positif');
      expect(createRes.body.data.sentiment_analysis.source).toBe('rating_fallback');
      expect(fetchSpy).not.toHaveBeenCalled();

      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        email: 'admin@catcafe.com',
        role: 'admin',
      });
      FeedbackRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        rating: 5,
        comment: '',
        sentiment_label: 'Positif',
      });

      const analyzeRes = await request(app)
        .post(`/api/v1/feedbacks/${sampleId}/analyze`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(analyzeRes.status).toBe(400);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('POST /api/v1/feedbacks should call Cafe Sentiment AI /predict with X-API-Key and map label/score response', async () => {
      env.SENTIMENT.BASE_URL = 'https://artixz20-fundraise.hf.space';
      env.SENTIMENT.API_KEY = 'test-cafe-sentiment-key';

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          label: 'positif',
          score: 0.999588,
        }),
      });

      FeedbackRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const res = await request(app).post('/api/v1/feedbacks').send({
        customer_name: 'Budi Santoso',
        rating: 5,
        comment: 'Kafe nyaman, kopinya enak, dan kucingnya ramah sekali!',
      });

      expect(res.status).toBe(201);
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://artixz20-fundraise.hf.space/predict',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'X-API-Key': 'test-cafe-sentiment-key',
          }),
          body: JSON.stringify({
            text: 'Kafe nyaman, kopinya enak, dan kucingnya ramah sekali!',
          }),
        })
      );
      expect(res.body.data.sentiment_label).toBe('Positif');
      expect(res.body.data.sentiment_confidence).toBe(0.9996);
      expect(res.body.data.sentiment_analysis.source).toBe('ai_service');
    });

    it('POST /api/v1/feedbacks should fall back cleanly if Sentiment AI fails', async () => {
      env.SENTIMENT.BASE_URL = 'https://artixz20-fundraise.hf.space';
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('ETIMEDOUT'));

      FeedbackRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
      }));

      const res = await request(app).post('/api/v1/feedbacks').send({
        customer_name: 'Dewi',
        rating: 2,
        comment: 'Menunggu pesanan minuman cukup lama.',
      });

      expect(res.status).toBe(201);
      expect(res.body.data.sentiment_label).toBe('Negatif');
      expect(res.body.data.sentiment_analysis.source).toBe('rating_fallback');
    });

    it('POST /api/v1/feedbacks/:id/analyze should re-analyze existing feedback via Cafe Sentiment AI (X-API-Key, label/score)', async () => {
      env.SENTIMENT.BASE_URL = 'https://artixz20-fundraise.hf.space';
      env.SENTIMENT.API_KEY = 'test-cafe-sentiment-key';

      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        email: 'admin@catcafe.com',
        role: 'admin',
      });
      FeedbackRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        rating: 4,
        comment: 'Pelayanan lambat sekali hari ini.',
        sentiment_label: 'Positif',
      });

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          label: 'negatif',
          score: 0.99874,
        }),
      });

      FeedbackRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
      }));

      const res = await request(app)
        .post(`/api/v1/feedbacks/${sampleId}/analyze`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://artixz20-fundraise.hf.space/predict',
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-API-Key': 'test-cafe-sentiment-key' }),
        })
      );
      expect(res.body.data.sentiment_label).toBe('Negatif');
      expect(res.body.data.sentiment_confidence).toBe(0.9987);
      expect(res.body.data.sentiment_analysis.source).toBe('ai_service');
    });

    it('GET /api/v1/feedbacks should omit user_id from public responses', async () => {
      FeedbackRepository.findAll.mockResolvedValueOnce({
        feedbacks: [
          {
            id: sampleId,
            user_id: 'user-uuid-secret',
            customer_name: 'Nadia',
            rating: 5,
            comment: 'Kafe sangat nyaman.',
            sentiment_label: 'Positif',
          },
        ],
        total: 1,
      });

      const res = await request(app).get('/api/v1/feedbacks');

      expect(res.status).toBe(200);
      expect(res.body.data[0].customer_name).toBe('Nadia');
      expect(res.body.data[0].user_id).toBeUndefined();
    });

    it('GET /api/v1/feedbacks/summary should return rating & sentiment summary', async () => {
      FeedbackRepository.getSummary.mockResolvedValueOnce({
        total_reviews: 3,
        average_rating: 3.67,
        positive_count: 2,
        neutral_count: 0,
        negative_count: 1,
      });

      const res = await request(app).get('/api/v1/feedbacks/summary');

      expect(res.status).toBe(200);
      expect(res.body.data.total_reviews).toBe(3);
      expect(res.body.data.negative_count).toBe(1);
    });

    it('PATCH /api/v1/feedbacks/:id/sentiment should update sentiment label for Admin', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        email: 'admin@catcafe.com',
        role: 'admin',
      });
      FeedbackRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        rating: 2,
        sentiment_label: 'Negatif',
      });
      FeedbackRepository.update.mockResolvedValueOnce({
        id: sampleId,
        sentiment_label: 'Negatif',
        sentiment_confidence: 0.91,
        is_wa_notified: true,
      });

      const res = await request(app)
        .patch(`/api/v1/feedbacks/${sampleId}/sentiment`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          sentiment_label: 'Negatif',
          sentiment_confidence: 0.91,
          is_wa_notified: true,
        });

      expect(res.status).toBe(200);
      expect(res.body.data.is_wa_notified).toBe(true);
    });
  });
});
