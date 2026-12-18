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
vi.mock('../../src/repositories/cat.repository.js');
vi.mock('../../src/repositories/adoption.repository.js');
vi.mock('../../src/repositories/modelReview.repository.js');
vi.mock('../../src/repositories/siteSetting.repository.js');

import { env } from '../../src/config/env.js';
import { UserRepository } from '../../src/repositories/user.repository.js';
import { CatRepository } from '../../src/repositories/cat.repository.js';
import { AdoptionRepository } from '../../src/repositories/adoption.repository.js';
import { ModelReviewRepository } from '../../src/repositories/modelReview.repository.js';
import { SiteSettingRepository } from '../../src/repositories/siteSetting.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import app from '../../src/app.js';

describe('Adoption Flow & AI Matchmaking Integration Tests (/api/v1/adoptions)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const otherUserId = '22222222-2222-4222-8222-222222222222';
  const adminId = '99999999-9999-4999-8999-999999999999';
  const catId = '8ce599f6-50a4-4d60-83fc-7aab98cd20c3';
  const prefId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const recId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const ticketId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

  const userToken = AuthService.generateToken({
    id: userId,
    email: 'adopter@example.com',
    role: 'user',
  });

  const adminToken = AuthService.generateToken({
    id: adminId,
    email: 'admin@catcafe.com',
    role: 'admin',
  });

  const mockUserAuth = () => {
    UserRepository.findById.mockResolvedValueOnce({
      id: userId,
      full_name: 'Nadia Adopter',
      email: 'adopter@example.com',
      whatsapp_number: '081234567890',
      city_or_address: 'Depok',
      role: 'user',
    });
  };

  const mockAdminAuth = () => {
    UserRepository.findById.mockResolvedValueOnce({
      id: adminId,
      full_name: 'Kak Meydi',
      email: 'admin@catcafe.com',
      role: 'admin',
    });
  };

  const futureDate = '2099-12-20';

  const validStep1Body = {
    housing_type: 'Rumah tapak',
    care_location: ['Indoor', 'Semi-Outdoor'],
    existing_cat_count: '1-2',
    has_children: 0,
    cat_experience: 1,
    daily_alone_hours: '0-4',
    pref_friendly: 5,
    pref_energy: 2,
    pref_gender: 'Jantan',
    pref_age: 'Remaja',
  };

  const validStep2Body = {
    recommendation_id: recId,
    financial_readiness: 'Ya',
    existing_cats_sterilized: 'Sudah',
    occupation: 'Karyawan Swasta',
    adoption_reason: 'Teman keluarga',
    readiness_level: 'Sangat siap',
    is_commitment_agreed: true,
    proposed_interview_date: futureDate,
    proposed_interview_time: '13:00',
  };

  let originalAiSecret;
  let originalRecUrl;
  let originalInboundToken;
  let originalCatWebhookUrl;
  let originalModelReviewSentimentUrl;
  let originalModelReviewSentimentKey;

  beforeEach(() => {
    vi.clearAllMocks();
    originalAiSecret = env.AI_MODEL.WEBHOOK_SECRET;
    originalRecUrl = env.AI_MODEL.RECOMMENDATION_URL;
    originalInboundToken = env.AI_MODEL.INBOUND_TOKEN;
    originalCatWebhookUrl = env.AI_MODEL.CAT_WEBHOOK_URL;
    originalModelReviewSentimentUrl = env.MODEL_REVIEW_SENTIMENT.BASE_URL;
    originalModelReviewSentimentKey = env.MODEL_REVIEW_SENTIMENT.API_KEY;
    env.AI_MODEL.WEBHOOK_SECRET = 'test-ai-secret';
    env.AI_MODEL.RECOMMENDATION_URL = '';
    env.AI_MODEL.INBOUND_TOKEN = '';
    env.AI_MODEL.CAT_WEBHOOK_URL = '';
    env.MODEL_REVIEW_SENTIMENT.BASE_URL = '';
    env.MODEL_REVIEW_SENTIMENT.API_KEY = '';
  });

  afterEach(() => {
    env.AI_MODEL.WEBHOOK_SECRET = originalAiSecret;
    env.AI_MODEL.RECOMMENDATION_URL = originalRecUrl;
    env.AI_MODEL.INBOUND_TOKEN = originalInboundToken;
    env.AI_MODEL.CAT_WEBHOOK_URL = originalCatWebhookUrl;
    env.MODEL_REVIEW_SENTIMENT.BASE_URL = originalModelReviewSentimentUrl;
    env.MODEL_REVIEW_SENTIMENT.API_KEY = originalModelReviewSentimentKey;
    vi.restoreAllMocks();
  });

  describe('Step 1 — Preferences & AI Recommendations', () => {
    it('POST /api/v1/adoptions/preferences should encode 15-bit vector, rank candidates via local Pencocokan engine, and return 201', async () => {
      mockUserAuth();
      AdoptionRepository.getNextAdopterCode.mockResolvedValueOnce('U001');
      CatRepository.findForAiFeed.mockResolvedValueOnce([
        {
          id: catId,
          cat_code: 'BK002',
          name: 'Spot',
          photo_url: 'https://images.unsplash.com/photo-1',
          age_category: 'Remaja',
          gender: 'Jantan',
          weight_kg: 3.0,
          req_housing: 'Rumah tapak; Apartemen',
          req_care_area: 'Indoor; Semi-Outdoor',
          compatible_with_cats: 'Ya',
          requires_cat_companion: 'Ya',
          compatible_with_kids: 'Ya',
          req_experience: 'Pemula',
          friendliness_score: 5,
          energy_level: 'Tinggi',
          needs_regular_play: 'Ya',
          status: 'Tersedia',
          is_in_cafe: 'Ya',
        },
      ]);

      AdoptionRepository.createPreferenceAndRecommendations.mockImplementationOnce(
        async (_uid, prefPayload, scored) => ({
          preference: { id: prefId, ...prefPayload },
          recommendations: scored.map((s) => ({
            id: recId,
            preference_id: prefId,
            cat_id: s.cat.id,
            rank_order: s.rank_order,
            match_score: s.match_score,
            match_reasons: s.match_reasons,
            score_source: s.score_source,
            cat: { id: s.cat.id, cat_code: s.cat.cat_code, name: s.cat.name },
          })),
        })
      );

      const res = await request(app)
        .post('/api/v1/adoptions/preferences')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validStep1Body);

      expect(res.status).toBe(201);
      expect(res.body.data.recommendation_source).toBe('local_pencocokan_fallback');
      expect(res.body.data.recommendation_source_note).toContain('fallback backend');
      expect(res.body.data.preference.care_location).toBe('Indoor; Semi-Outdoor');
      expect(res.body.data.recommendations[0].match_score).toBeGreaterThan(0.9);
      expect(res.body.data.recommendations[0].score_source).toBe('local_pencocokan_fallback');
      expect(Array.isArray(res.body.data.recommendations[0].match_reasons)).toBe(true);
    });

    it('POST /api/v1/adoptions/preferences should send OpenAPI AdopterProfile only and accept lean external AI model response', async () => {
      env.AI_MODEL.RECOMMENDATION_URL = 'https://ai.bilikkucing.test/recommendations';
      env.AI_MODEL.INBOUND_TOKEN = 'test-hf-bearer';
      mockUserAuth();
      AdoptionRepository.getNextAdopterCode.mockResolvedValueOnce('U002');
      CatRepository.findForAiFeed.mockResolvedValueOnce([
        {
          id: catId,
          cat_code: 'BK002',
          name: 'Spot',
          age_category: 'Remaja',
          gender: 'Jantan',
          req_housing: 'Rumah tapak',
          req_care_area: 'Indoor',
          compatible_with_cats: 'Ya',
          requires_cat_companion: 'Tidak',
          compatible_with_kids: 'Ya',
          req_experience: 'Pemula',
          friendliness_score: 5,
          energy_level: 'Tinggi',
          needs_regular_play: 'Ya',
          status: 'Tersedia',
          is_in_cafe: 'Ya',
        },
      ]);

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          recommendations: [
            {
              cat_id: catId,
              match_score: 0.79364,
              match_reasons: [],
              rank_order: 1,
            },
          ],
        }),
      });

      AdoptionRepository.createPreferenceAndRecommendations.mockImplementationOnce(
        async (_uid, prefPayload, scored) => ({
          preference: { id: prefId, ...prefPayload },
          recommendations: scored.map((s) => ({
            id: recId,
            preference_id: prefId,
            cat_id: s.cat.id,
            rank_order: s.rank_order,
            match_score: s.match_score,
            match_reasons: s.match_reasons,
            score_source: s.score_source,
            cat: { id: s.cat.id, cat_code: s.cat.cat_code, name: s.cat.name },
          })),
        })
      );

      const res = await request(app)
        .post('/api/v1/adoptions/preferences')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validStep1Body);

      expect(res.status).toBe(201);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [calledUrl, fetchOpts] = fetchSpy.mock.calls[0];
      expect(calledUrl).toBe('https://ai.bilikkucing.test/recommendations');
      expect(fetchOpts.headers).toMatchObject({
        Authorization: 'Bearer test-hf-bearer',
        'x-ai-webhook-secret': 'test-ai-secret',
      });
      const sentBody = JSON.parse(fetchOpts.body);
      expect(sentBody).toEqual({
        adopter: {
          adopter_id: 'U002',
          pref_ramah: 5,
          pref_energi: 'Aktif',
          jam_ditinggal: '0-4',
          pref_gender: 'Jantan',
          pref_umur: 'Remaja',
          ada_anak: 'Tidak',
          jml_kucing: '1-2',
          pengalaman: 'Berpengalaman',
          tipe_hunian: 'Rumah tapak',
          lokasi_pemeliharaan: 'Indoor',
        },
      });
      expect(sentBody.cats).toBeUndefined();
      expect(res.body.data.recommendation_source).toBe('ai_service');
      expect(res.body.data.recommendation_source_note).toBe(
        'Kalkulasi rekomendasi berasal dari model AI eksternal'
      );
      expect(res.body.data.recommendations[0]).toMatchObject({
        cat_id: catId,
        match_score: 0.7936,
        match_reasons: [],
        rank_order: 1,
        score_source: 'ai_service',
      });
    });

    it('POST /api/v1/adoptions/preferences should fall back to local Pencocokan when external AI cat_ids do not match DB candidates', async () => {
      env.AI_MODEL.RECOMMENDATION_URL = 'https://ai.bilikkucing.test/recommendations';
      mockUserAuth();
      AdoptionRepository.getNextAdopterCode.mockResolvedValueOnce('U003');
      CatRepository.findForAiFeed.mockResolvedValueOnce([
        {
          id: catId,
          cat_code: 'BK002',
          name: 'Spot',
          age_category: 'Remaja',
          gender: 'Jantan',
          req_housing: 'Rumah tapak',
          req_care_area: 'Indoor',
          compatible_with_cats: 'Ya',
          requires_cat_companion: 'Tidak',
          compatible_with_kids: 'Ya',
          req_experience: 'Pemula',
          friendliness_score: 5,
          energy_level: 'Tinggi',
          needs_regular_play: 'Ya',
          status: 'Tersedia',
          is_in_cafe: 'Ya',
        },
      ]);

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          recommendations: [
            {
              cat_id: '99999999-0000-4000-8000-000000000000',
              match_score: 0.99,
              match_reasons: [],
              rank_order: 1,
            },
          ],
        }),
      });

      AdoptionRepository.createPreferenceAndRecommendations.mockImplementationOnce(
        async (_uid, prefPayload, scored) => ({
          preference: { id: prefId, ...prefPayload },
          recommendations: scored.map((s) => ({
            id: recId,
            preference_id: prefId,
            cat_id: s.cat.id,
            rank_order: s.rank_order,
            match_score: s.match_score,
            match_reasons: s.match_reasons,
            score_source: s.score_source,
            cat: { id: s.cat.id, cat_code: s.cat.cat_code, name: s.cat.name },
          })),
        })
      );

      const res = await request(app)
        .post('/api/v1/adoptions/preferences')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validStep1Body);

      expect(res.status).toBe(201);
      expect(res.body.data.recommendation_source).toBe('local_pencocokan_fallback');
      expect(res.body.data.recommendation_source_note).toContain('cat_id dari model AI eksternal tidak cocok');
      expect(res.body.data.recommendations[0].cat_id).toBe(catId);
      expect(res.body.data.recommendations[0].score_source).toBe('local_pencocokan_fallback');
    });

    it('GET /api/v1/adoptions/recommendations/me should return recommendation_source and recommendation_source_note', async () => {
      mockUserAuth();
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce({
        id: prefId,
        adopter_code: 'U001',
      });
      AdoptionRepository.findRecommendationsByPreferenceId.mockResolvedValueOnce([
        {
          id: recId,
          preference_id: prefId,
          cat_id: catId,
          rank_order: 1,
          match_score: 0.85,
          match_reasons: ['Cocok tinggal di rumah tapak'],
          score_source: 'ai_service',
        },
      ]);

      const res = await request(app)
        .get('/api/v1/adoptions/recommendations/me')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.recommendation_source).toBe('ai_service');
      expect(res.body.data.recommendation_source_note).toBe(
        'Kalkulasi rekomendasi berasal dari model AI eksternal'
      );
      expect(res.body.data.recommendations[0].score_source).toBe('ai_service');
    });

    it('POST /api/v1/adoptions/preferences should return 401 when JWT user no longer exists in DB', async () => {
      UserRepository.findById.mockResolvedValueOnce(null);

      const res = await request(app)
        .post('/api/v1/adoptions/preferences')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validStep1Body);

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(AdoptionRepository.createPreferenceAndRecommendations).not.toHaveBeenCalled();
    });

    it('GET /api/v1/cats/:idOrCode should attach my_recommendation when logged in', async () => {
      mockUserAuth();
      CatRepository.findByCatCode.mockResolvedValueOnce({
        id: catId,
        cat_code: 'BK002',
        name: 'Spot',
        photos: [],
      });
      AdoptionRepository.findActiveRecommendationForUserCat.mockResolvedValueOnce({
        recommendation_id: recId,
        rank_order: 1,
        match_score: 0.9428,
        match_reasons: [],
      });

      const res = await request(app)
        .get('/api/v1/cats/BK002')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.my_recommendation.recommendation_id).toBe(recId);
      expect(res.body.data.my_recommendation.match_score).toBe(0.9428);
    });
  });

  describe('Step 2 — Direct Cat Pick or AI Recommendation & Adoption Ticket Submission', () => {
    it('should return 422 when both cat_id and recommendation_id are missing', async () => {
      mockUserAuth();
      const { recommendation_id: _omitted, ...noTargetBody } = validStep2Body;

      const res = await request(app)
        .post('/api/v1/adoptions/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send(noTargetBody);

      expect(res.status).toBe(422);
    });

    it('should allow direct cat_id adoption without recommendation_id, keep cat Tersedia on submission, and omit interview schedule when not provided', async () => {
      env.AI_MODEL.CAT_WEBHOOK_URL = 'https://ai.bilikkucing.test/events';
      env.AI_MODEL.WEBHOOK_SECRET = 'test-ai-secret';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
      });

      mockUserAuth();
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce(null);
      let capturedTicketPayload = null;
      AdoptionRepository.createTicketAndLockCat.mockImplementationOnce(
        async ({ generateCode, buildTicketPayload }) => {
          const code = generateCode();
          capturedTicketPayload = buildTicketPayload(code);
          const cat = { id: catId, cat_code: 'BK002', name: 'Spot', status: 'Tersedia' };
          return {
            ticket: { id: ticketId, ...capturedTicketPayload },
            cat,
          };
        }
      );
      SiteSettingRepository.getFirst.mockResolvedValueOnce({ whatsapp_number: '085888768152' });
      AdoptionRepository.findTicketById.mockResolvedValueOnce({
        id: ticketId,
        ticket_code: 'ADP-2026-A1B2C3D4',
        preference_id: null,
        recommendation_id: null,
        preference_summary: null,
        recommendation_summary: null,
        status: 'Menunggu Konfirmasi WA',
        cat: { id: catId, cat_code: 'BK002', name: 'Spot', status: 'Tersedia' },
      });

      const {
        recommendation_id: _omitted,
        proposed_interview_date: _d,
        proposed_interview_time: _t,
        ...directBody
      } = validStep2Body;
      const res = await request(app)
        .post('/api/v1/adoptions/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ ...directBody, cat_id: catId });

      expect(res.status).toBe(201);
      expect(AdoptionRepository.createTicketAndLockCat).toHaveBeenCalledWith(
        expect.objectContaining({
          userId,
          catId,
          maxActiveTickets: 1,
        })
      );
      expect(capturedTicketPayload.ticket_code).toMatch(/^ADP-\d{4}-[A-F0-9]{8}$/);
      expect(capturedTicketPayload).toMatchObject({
        cat_id: catId,
        preference_id: null,
        recommendation_id: null,
        proposed_interview_date: null,
        proposed_interview_time: null,
      });
      expect(fetchSpy).not.toHaveBeenCalled();
      const waText = decodeURIComponent(res.body.data.whatsapp_confirmation_url);
      expect(waText).toContain('Kesiapan Adopsi: Sangat siap');
      expect(waText).not.toContain('Usulan Jadwal Wawancara');
    });

    it('should return 403 if recommendation belongs to another user', async () => {
      mockUserAuth();
      AdoptionRepository.findRecommendationById.mockResolvedValueOnce({
        id: recId,
        user_id: otherUserId,
        preference_id: prefId,
        cat_id: catId,
        match_score: '0.9000',
      });

      const res = await request(app)
        .post('/api/v1/adoptions/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validStep2Body);

      expect(res.status).toBe(403);
    });

    it('should return 400 with SCREENING_OUTDATED if recommendation belongs to an old preference session', async () => {
      mockUserAuth();
      AdoptionRepository.findRecommendationById.mockResolvedValueOnce({
        id: recId,
        user_id: userId,
        preference_id: '00000000-0000-4000-8000-000000000099',
        cat_id: catId,
        match_score: '0.8000',
      });
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce({
        id: prefId,
        user_id: userId,
        is_active: true,
      });

      const res = await request(app)
        .post('/api/v1/adoptions/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validStep2Body);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('SCREENING_OUTDATED');
    });

    it('should create adoption ticket with Red Flag badge & WA link (Policy 2A)', async () => {
      mockUserAuth();
      AdoptionRepository.findRecommendationById.mockResolvedValueOnce({
        id: recId,
        user_id: userId,
        preference_id: prefId,
        cat_id: catId,
        match_score: '0.4500',
        match_reasons: [],
      });
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce({
        id: prefId,
        user_id: userId,
        housing_type: 'Kost',
        existing_cat_count: '0',
        cat_experience: 0,
        is_active: true,
      });
      AdoptionRepository.createTicketAndLockCat.mockImplementationOnce(
        async ({ generateCode, buildTicketPayload }) => {
          const ticket = { id: ticketId, ...buildTicketPayload(generateCode()) };
          const cat = { id: catId, cat_code: 'BK002', name: 'Spot', status: 'Tersedia' };
          return { ticket, cat, updatedCat: { ...cat, status: 'Dalam proses' } };
        }
      );
      SiteSettingRepository.getFirst.mockResolvedValueOnce({ whatsapp_number: '085888768152' });
      AdoptionRepository.findTicketById.mockResolvedValueOnce({
        id: ticketId,
        ticket_code: 'ADP-2026-ABCD',
        has_red_flag: true,
        risk_level: 'Red Flag',
        status: 'Menunggu Konfirmasi WA',
      });

      const res = await request(app)
        .post('/api/v1/adoptions/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          ...validStep2Body,
          occupation: 'Pelajar / Mahasiswa',
          adoption_reason: 'Ingin merawat kucing bersama keluarga besar',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.has_red_flag).toBe(true);
      expect(res.body.data.risk_level).toBe('Red Flag');
      expect(res.body.data.whatsapp_confirmation_url).toContain('https://wa.me/6285888768152');
      expect(decodeURIComponent(res.body.data.whatsapp_confirmation_url)).toContain('(13:00 WIB)');
    });

    it('should validate optional proposed_interview_time in 24-hour HH:mm format and normalize HH:mm:ss', async () => {
      for (const badTime of ['Siang 13:00', '25:00']) {
        mockUserAuth();
        const badRes = await request(app)
          .post('/api/v1/adoptions/tickets')
          .set('Authorization', `Bearer ${userToken}`)
          .send({ ...validStep2Body, proposed_interview_time: badTime });
        expect(badRes.status).toBe(422);
      }

      mockUserAuth();
      AdoptionRepository.findRecommendationById.mockResolvedValueOnce({
        id: recId,
        user_id: userId,
        preference_id: prefId,
        cat_id: catId,
        match_score: '0.8000',
        match_reasons: [],
      });
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce({
        id: prefId,
        user_id: userId,
        housing_type: 'Rumah tapak',
        existing_cat_count: '1-2',
        cat_experience: 1,
        is_active: true,
      });
      let savedTimePayload = null;
      AdoptionRepository.createTicketAndLockCat.mockImplementationOnce(
        async ({ generateCode, buildTicketPayload }) => {
          savedTimePayload = buildTicketPayload(generateCode());
          const cat = { id: catId, cat_code: 'BK002', name: 'Spot', status: 'Tersedia' };
          return {
            ticket: { id: ticketId, ...savedTimePayload },
            cat,
            updatedCat: { ...cat, status: 'Dalam proses' },
          };
        }
      );
      SiteSettingRepository.getFirst.mockResolvedValueOnce({ whatsapp_number: '085888768152' });
      AdoptionRepository.findTicketById.mockResolvedValueOnce({
        id: ticketId,
        ticket_code: 'ADP-2026-WXYZ1234',
        proposed_interview_time: '13:30',
        status: 'Menunggu Konfirmasi WA',
      });

      const okRes = await request(app)
        .post('/api/v1/adoptions/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ ...validStep2Body, proposed_interview_time: '13:30:00' });

      expect(okRes.status).toBe(201);
      expect(savedTimePayload.proposed_interview_time).toBe('13:30');
      expect(decodeURIComponent(okRes.body.data.whatsapp_confirmation_url)).toContain('(13:30 WIB)');
    });

    it('should return 409 when user already has an active adoption ticket, and expose GET /form-options', async () => {
      mockUserAuth();
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce(null);
      const conflictErr = new Error(
        'You already have an active adoption ticket (ADP-2026-11112222). Only 1 active adoption request is allowed at a time.'
      );
      conflictErr.statusCode = 409;
      conflictErr.isOperational = true;
      AdoptionRepository.createTicketAndLockCat.mockRejectedValueOnce(conflictErr);

      const { recommendation_id: _omitted, ...directBody } = validStep2Body;
      const limitRes = await request(app)
        .post('/api/v1/adoptions/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ ...directBody, cat_id: catId });

      expect(limitRes.status).toBe(409);

      const optsRes = await request(app).get('/api/v1/adoptions/form-options');
      expect(optsRes.status).toBe(200);
      expect(optsRes.body.data.occupations.safe).toContain('Karyawan Swasta');
      expect(optsRes.body.data.occupations.yellow).toContain('Pelajar / Mahasiswa');
      expect(optsRes.body.data.adoption_reasons).toContain('Teman keluarga');
    });

    it('PATCH /api/v1/adoptions/tickets/:id/cancel from Menunggu Konfirmasi WA should revert cat to Tersedia and dispatch AI webhook', async () => {
      env.AI_MODEL.CAT_WEBHOOK_URL = 'https://ai.bilikkucing.test/events';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
      });

      mockUserAuth();
      AdoptionRepository.findTicketById
        .mockResolvedValueOnce({
          id: ticketId,
          user_id: userId,
          cat_id: catId,
          status: 'Menunggu Konfirmasi WA',
          cat: { id: catId, cat_code: 'BK002', status: 'Dalam proses' },
        })
        .mockResolvedValueOnce({
          id: ticketId,
          user_id: userId,
          cat_id: catId,
          status: 'Dibatalkan',
          cat: { id: catId, cat_code: 'BK002', status: 'Tersedia' },
        });
      AdoptionRepository.updateTicket.mockResolvedValueOnce({ id: ticketId });
      AdoptionRepository.countOtherActiveInterviewTicketsForCat.mockResolvedValueOnce(0);
      CatRepository.update.mockResolvedValueOnce({
        id: catId,
        cat_code: 'BK002',
        status: 'Tersedia',
        updated_at: '2026-12-10T04:05:00.000Z',
      });

      const res = await request(app)
        .patch(`/api/v1/adoptions/tickets/${ticketId}/cancel`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(CatRepository.update).toHaveBeenCalledWith(catId, { status: 'Tersedia' }, null);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toMatchObject({
        event: 'cat.status_changed',
        cat_id: catId,
        status: 'Tersedia',
      });
    });
  });

  describe('Step 3 — Admin Review, Cat Status Sync (Policy 3A), & Training Pairs', () => {
    it('PATCH /api/v1/adoptions/tickets/:id should transition to Jadwal Wawancara Disepakati -> cat Dalam proses + AI webhook, guard double-booking 409, and Disetujui -> cat Diadopsi + training pair', async () => {
      env.AI_MODEL.CAT_WEBHOOK_URL = 'https://ai.bilikkucing.test/events';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
      });

      mockAdminAuth();
      AdoptionRepository.findTicketById
        .mockResolvedValueOnce({
          id: ticketId,
          user_id: userId,
          cat_id: catId,
          preference_id: prefId,
          status: 'Menunggu Konfirmasi WA',
          cat: { id: catId, cat_code: 'BK002', status: 'Tersedia' },
        })
        .mockResolvedValueOnce({
          id: ticketId,
          status: 'Jadwal Wawancara Disepakati',
          cat: { id: catId, cat_code: 'BK002', status: 'Dalam proses' },
        });
      AdoptionRepository.updateTicket.mockResolvedValueOnce({ id: ticketId });
      CatRepository.update.mockResolvedValueOnce({
        id: catId,
        cat_code: 'BK002',
        status: 'Dalam proses',
        updated_at: '2026-12-09T12:00:00.000Z',
      });

      const schedRes = await request(app)
        .patch(`/api/v1/adoptions/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'Jadwal Wawancara Disepakati',
          scheduled_interview_date: futureDate,
          scheduled_interview_time: '14:00',
        });

      expect(schedRes.status).toBe(200);
      expect(CatRepository.update).toHaveBeenCalledWith(
        catId,
        { status: 'Dalam proses' },
        null
      );
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://ai.bilikkucing.test/events',
        expect.objectContaining({
          body: expect.stringContaining('"status":"Dalam proses"'),
        })
      );

      // Guard double-booking if cat already has another active interview
      mockAdminAuth();
      AdoptionRepository.findTicketById.mockResolvedValueOnce({
        id: ticketId,
        user_id: userId,
        cat_id: catId,
        preference_id: prefId,
        status: 'Menunggu Konfirmasi WA',
        cat: { id: catId, cat_code: 'BK002', status: 'Dalam proses' },
      });
      AdoptionRepository.countOtherActiveInterviewTicketsForCat.mockResolvedValueOnce(1);

      const conflictSchedRes = await request(app)
        .patch(`/api/v1/adoptions/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'Jadwal Wawancara Disepakati',
          scheduled_interview_date: futureDate,
          scheduled_interview_time: '15:00',
        });
      expect(conflictSchedRes.status).toBe(409);

      // Approve after Wawancara Selesai
      mockAdminAuth();
      AdoptionRepository.findTicketById
        .mockResolvedValueOnce({
          id: ticketId,
          user_id: userId,
          cat_id: catId,
          preference_id: prefId,
          status: 'Wawancara Selesai',
          cat: { id: catId, cat_code: 'BK002', status: 'Dalam proses' },
        })
        .mockResolvedValueOnce({
          id: ticketId,
          status: 'Disetujui (Diadopsi)',
          cat: { id: catId, cat_code: 'BK002', status: 'Diadopsi', is_in_cafe: 'Tidak' },
        });
      AdoptionRepository.updateTicket.mockResolvedValueOnce({ id: ticketId });
      CatRepository.update.mockResolvedValueOnce({
        id: catId,
        cat_code: 'BK002',
        status: 'Diadopsi',
        is_in_cafe: 'Tidak',
        updated_at: '2026-12-09T12:00:00.000Z',
      });
      AdoptionRepository.findPreferenceById.mockResolvedValueOnce({
        id: prefId,
        adopter_code: 'U001',
        ...validStep1Body,
        care_location: 'Indoor; Semi-Outdoor',
      });
      CatRepository.findById.mockResolvedValueOnce({
        id: catId,
        cat_code: 'BK002',
        age_category: 'Remaja',
        gender: 'Jantan',
        req_housing: 'Rumah tapak; Apartemen',
        req_care_area: 'Indoor; Semi-Outdoor',
        compatible_with_cats: 'Ya',
        requires_cat_companion: 'Ya',
        compatible_with_kids: 'Ya',
        req_experience: 'Pemula',
        friendliness_score: 5,
        energy_level: 'Tinggi',
        needs_regular_play: 'Ya',
      });
      AdoptionRepository.createTrainingPair.mockResolvedValueOnce({ id: 'pair-1' });

      const approveRes = await request(app)
        .patch(`/api/v1/adoptions/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'Disetujui (Diadopsi)', admin_notes: 'Wawancara lancar dan cocok' });

      expect(approveRes.status).toBe(200);
      expect(CatRepository.update).toHaveBeenCalledWith(
        catId,
        { status: 'Diadopsi', is_in_cafe: 'Tidak' },
        null
      );
      expect(AdoptionRepository.createTrainingPair).toHaveBeenCalledWith(
        expect.objectContaining({
          target_kecocokan: 1,
          labeling_source: 'adoption_outcome',
        })
      );
    });

    it('GET /api/v1/adoptions/training-pairs should accept x-ai-webhook-secret', async () => {
      AdoptionRepository.findTrainingPairs.mockResolvedValueOnce({
        pairs: [{ id: 'pair-1', target_kecocokan: 0.9428, labeling_source: 'cosine_penalty' }],
        total: 1,
      });

      const res = await request(app)
        .get('/api/v1/adoptions/training-pairs')
        .set('x-ai-webhook-secret', 'test-ai-secret');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
    });

    it('PATCH /api/v1/adoptions/tickets/:id should reject invalid scheduled_interview_time with 422', async () => {
      mockAdminAuth();
      const res = await request(app)
        .patch(`/api/v1/adoptions/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'Jadwal Wawancara Disepakati',
          scheduled_interview_time: '14:00 WIB',
        });

      expect(res.status).toBe(422);
    });

    it('GET /api/v1/adoptions/tickets/me and GET /api/v1/adoptions/tickets should include nested cat info', async () => {
      const ticketSample = {
        id: ticketId,
        ticket_code: 'ADP-2026-DIR1',
        applicant_name: 'Nadia Adopter',
        status: 'Menunggu Konfirmasi WA',
        risk_level: 'Aman',
        cat: {
          id: catId,
          cat_code: 'BK002',
          name: 'Spot',
          photo_url: 'https://images.unsplash.com/photo-1',
          age_category: 'Remaja',
          gender: 'Jantan',
          status: 'Dalam proses',
        },
      };

      mockUserAuth();
      AdoptionRepository.findAllTickets.mockResolvedValueOnce({ tickets: [ticketSample], total: 1 });
      const userRes = await request(app)
        .get('/api/v1/adoptions/tickets/me')
        .set('Authorization', `Bearer ${userToken}`);

      expect(userRes.status).toBe(200);
      expect(userRes.body.data[0].cat).toMatchObject({
        id: catId,
        cat_code: 'BK002',
        name: 'Spot',
        status: 'Dalam proses',
      });

      mockAdminAuth();
      AdoptionRepository.findAllTickets.mockResolvedValueOnce({ tickets: [ticketSample], total: 1 });
      const adminRes = await request(app)
        .get('/api/v1/adoptions/tickets?search=Spot&readiness_level=Sangat%20siap&sort_by=priority')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(adminRes.status).toBe(200);
      expect(AdoptionRepository.findAllTickets).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'Spot',
          readinessLevel: 'Sangat siap',
          sortBy: 'priority',
        })
      );
      expect(adminRes.body.data[0].cat).toMatchObject({
        id: catId,
        cat_code: 'BK002',
        name: 'Spot',
        status: 'Dalam proses',
      });
    });

    it('should return structured error codes (INVALID_TRANSITION, CAT_NOT_AVAILABLE, ACTIVE_TICKET_LIMIT)', async () => {
      mockAdminAuth();
      AdoptionRepository.findTicketById.mockResolvedValueOnce({
        id: ticketId,
        status: 'Ditolak',
        cat_id: catId,
        cat: { id: catId, status: 'Tersedia' },
      });

      const invalidTransRes = await request(app)
        .patch(`/api/v1/adoptions/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'Disetujui (Diadopsi)' });

      expect(invalidTransRes.status).toBe(400);
      expect(invalidTransRes.body.code).toBe('INVALID_TRANSITION');
      expect(invalidTransRes.body.request_id).toBeTruthy();

      mockAdminAuth();
      AdoptionRepository.findTicketById.mockResolvedValueOnce({
        id: ticketId,
        status: 'Menunggu Konfirmasi WA',
        cat_id: catId,
        cat: { id: catId, name: 'Spot', status: 'Diadopsi' },
      });
      AdoptionRepository.updateTicket.mockResolvedValueOnce({ id: ticketId });

      const catNotAvailRes = await request(app)
        .patch(`/api/v1/adoptions/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'Jadwal Wawancara Disepakati' });

      expect(catNotAvailRes.status).toBe(409);
      expect(catNotAvailRes.body.code).toBe('CAT_NOT_AVAILABLE');

      const { AppError } = await import('../../src/utils/appError.js');
      mockUserAuth();
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce(null);
      AdoptionRepository.createTicketAndLockCat.mockRejectedValueOnce(
        new AppError('Already active', 409, null, 'ACTIVE_TICKET_LIMIT')
      );

      const { recommendation_id: _r, ...directBody } = validStep2Body;
      const limitRes = await request(app)
        .post('/api/v1/adoptions/tickets')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ ...directBody, cat_id: catId });

      expect(limitRes.status).toBe(409);
      expect(limitRes.body.code).toBe('ACTIVE_TICKET_LIMIT');
    });
  });

  describe('Recommendation Model Reviews (/api/v1/adoptions/reviews)', () => {
    const reviewId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

    it('POST /api/v1/adoptions/reviews should analyze sentiment via MODEL_REVIEW_SENTIMENT and persist result (201)', async () => {
      env.MODEL_REVIEW_SENTIMENT.BASE_URL = 'https://artixz20-fundtest.hf.space';
      env.MODEL_REVIEW_SENTIMENT.API_KEY = 'model-review-key';

      mockUserAuth();
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce({
        id: prefId,
        user_id: userId,
        adopter_code: 'U001',
      });
      ModelReviewRepository.findByUserAndPreference.mockResolvedValueOnce(null);

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'predicted',
          sentiment_label: 'positive',
          sentiment_score: 0.9999996,
          sentiment_score_0_100: 99.99996,
          confidence: 0.9999997,
          needs_review: false,
          truncated: false,
          model_version: 'ArtixZ20/Bilik-Kucing@358c7e49',
        }),
      });

      ModelReviewRepository.create.mockImplementationOnce(async (payload) => ({
        id: reviewId,
        ...payload,
        created_at: '2026-12-17T08:00:00.000Z',
      }));

      const res = await request(app)
        .post('/api/v1/adoptions/reviews')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          rating: 5,
          comment: 'Rekomendasinya cocok dan membantu saya memilih kucing.',
        });

      expect(res.status).toBe(201);
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://artixz20-fundtest.hf.space/predict',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'X-Sentiment-Key': 'model-review-key',
          }),
          body: JSON.stringify({
            text: 'Rekomendasinya cocok dan membantu saya memilih kucing.',
          }),
        })
      );
      expect(res.body.data).toMatchObject({
        id: reviewId,
        user_id: userId,
        preference_id: prefId,
        reviewer_name: 'Nadia Adopter',
        rating: 5,
        sentiment_label: 'Positif',
        sentiment_confidence: 1,
        sentiment_score: 1,
        sentiment_score_0_100: 100,
        needs_review: false,
        model_version: 'ArtixZ20/Bilik-Kucing@358c7e49',
        analysis_source: 'ai_service',
      });
      expect(res.body.data.sentiment_analysis.source).toBe('ai_service');
    });

    it('POST /api/v1/adoptions/reviews should fall back to rating baseline when Sentiment AI is unconfigured or unreachable', async () => {
      mockUserAuth();
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce({
        id: prefId,
        user_id: userId,
      });
      ModelReviewRepository.findByUserAndPreference.mockResolvedValueOnce(null);
      ModelReviewRepository.create.mockImplementationOnce(async (payload) => ({
        id: reviewId,
        ...payload,
      }));

      const unconfiguredRes = await request(app)
        .post('/api/v1/adoptions/reviews')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          rating: 2,
          comment: 'Kucing yang disarankan kurang sesuai dengan rumah saya.',
        });

      expect(unconfiguredRes.status).toBe(201);
      expect(unconfiguredRes.body.data.sentiment_label).toBe('Negatif');
      expect(unconfiguredRes.body.data.analysis_source).toBe('rating_fallback');
      expect(unconfiguredRes.body.data.sentiment_analysis.source).toBe('rating_fallback');
    });

    it('POST /api/v1/adoptions/reviews should return 400 when user has no active preference and 409 DUPLICATE_MODEL_REVIEW on duplicate', async () => {
      mockUserAuth();
      AdoptionRepository.findActivePreferenceByUserId.mockResolvedValueOnce(null);

      const noPrefRes = await request(app)
        .post('/api/v1/adoptions/reviews')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ rating: 5, comment: 'Bagus sekali rekomendasinya.' });

      expect(noPrefRes.status).toBe(400);

      mockUserAuth();
      AdoptionRepository.findPreferenceById.mockResolvedValueOnce({
        id: prefId,
        user_id: userId,
      });
      ModelReviewRepository.findByUserAndPreference.mockResolvedValueOnce({
        id: reviewId,
        user_id: userId,
        preference_id: prefId,
      });

      const dupRes = await request(app)
        .post('/api/v1/adoptions/reviews')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          preference_id: prefId,
          rating: 5,
          comment: 'Review ulang sesi rekomendasi yang sama.',
        });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.code).toBe('DUPLICATE_MODEL_REVIEW');
    });

    it('GET /api/v1/adoptions/reviews/me should return reviews owned by authenticated user', async () => {
      mockUserAuth();
      ModelReviewRepository.findAll.mockResolvedValueOnce({
        reviews: [
          {
            id: reviewId,
            user_id: userId,
            preference_id: prefId,
            rating: 5,
            sentiment_label: 'Positif',
          },
        ],
        total: 1,
      });

      const res = await request(app)
        .get('/api/v1/adoptions/reviews/me?page=1&limit=10')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(ModelReviewRepository.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ userId })
      );
      expect(res.body.data).toHaveLength(1);
    });

    it('Admin review endpoints should enforce Admin RBAC (403) and support list, summary, re-analyze, and delete (200)', async () => {
      mockUserAuth();
      const forbiddenRes = await request(app)
        .get('/api/v1/adoptions/reviews')
        .set('Authorization', `Bearer ${userToken}`);
      expect(forbiddenRes.status).toBe(403);

      mockAdminAuth();
      ModelReviewRepository.findAll.mockResolvedValueOnce({
        reviews: [{ id: reviewId, rating: 5, sentiment_label: 'Positif' }],
        total: 1,
      });
      const listRes = await request(app)
        .get('/api/v1/adoptions/reviews?needs_review=false')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(listRes.status).toBe(200);
      expect(ModelReviewRepository.findAll).toHaveBeenLastCalledWith(
        expect.objectContaining({ needsReview: false })
      );

      mockAdminAuth();
      ModelReviewRepository.getSummary.mockResolvedValueOnce({
        total_reviews: 1,
        average_rating: 5,
        average_sentiment_score_0_100: 99.9,
        positive_count: 1,
        neutral_count: 0,
        negative_count: 0,
        needs_review_count: 0,
      });
      const summaryRes = await request(app)
        .get('/api/v1/adoptions/reviews/summary')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(summaryRes.status).toBe(200);
      expect(summaryRes.body.data.total_reviews).toBe(1);

      env.MODEL_REVIEW_SENTIMENT.BASE_URL = 'https://artixz20-fundtest.hf.space';
      mockAdminAuth();
      ModelReviewRepository.findById.mockResolvedValueOnce({
        id: reviewId,
        comment: 'Rekomendasi masih kurang tepat.',
        sentiment_label: 'Netral',
      });
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'predicted',
          sentiment_label: 'negative',
          sentiment_score: -0.95,
          sentiment_score_0_100: 2.5,
          confidence: 0.96,
          needs_review: true,
          truncated: false,
          model_version: 'ArtixZ20/Bilik-Kucing@358c7e49',
        }),
      });
      ModelReviewRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: reviewId,
        ...payload,
      }));
      const analyzeRes = await request(app)
        .post(`/api/v1/adoptions/reviews/${reviewId}/analyze`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(analyzeRes.status).toBe(200);
      expect(analyzeRes.body.data.sentiment_label).toBe('Negatif');
      expect(analyzeRes.body.data.needs_review).toBe(true);

      mockAdminAuth();
      ModelReviewRepository.findById.mockResolvedValueOnce({ id: reviewId });
      ModelReviewRepository.delete.mockResolvedValueOnce(1);
      const delRes = await request(app)
        .delete(`/api/v1/adoptions/reviews/${reviewId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBe(200);
    });
  });
});
