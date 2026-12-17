import { describe, it, expect, vi, beforeEach } from 'vitest';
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
    call: vi.fn().mockResolvedValue([1, 1]),
    quit: vi.fn(),
  },
  checkRedisConnection: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/repositories/user.repository.js');
vi.mock('../../src/repositories/faq.repository.js');

import { UserRepository } from '../../src/repositories/user.repository.js';
import { FaqRepository } from '../../src/repositories/faq.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import app from '../../src/app.js';

describe('FAQs Integration Tests (/api/v1/faqs)', () => {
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

  const mockAdminAuth = () => {
    UserRepository.findById.mockResolvedValueOnce({
      id: 'admin-uuid-1',
      full_name: 'Admin Bilik Kucing',
      email: 'admin@catcafe.com',
      role: 'admin',
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/v1/faqs should force isActive=true for non-admin and allow is_active=false for Admin', async () => {
    FaqRepository.findAll.mockResolvedValueOnce({
      faqs: [
        {
          id: sampleId,
          question: 'Jam buka Bilik Kucing?',
          answer: 'Selasa - Minggu pukul 10.00 - 21.00 WIB.',
          category: 'Umum',
          display_order: 1,
          is_active: true,
        },
      ],
      total: 1,
    });

    const guestRes = await request(app).get('/api/v1/faqs?is_active=false');
    expect(guestRes.status).toBe(200);
    expect(FaqRepository.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: true })
    );

    mockAdminAuth();
    FaqRepository.findAll.mockResolvedValueOnce({ faqs: [], total: 0 });
    const adminRes = await request(app)
      .get('/api/v1/faqs?is_active=false')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(FaqRepository.findAll).toHaveBeenLastCalledWith(
      expect.objectContaining({ isActive: false })
    );
  });

  it('GET /api/v1/faqs/:id should hide inactive FAQ from non-admin (404) and show to Admin (200)', async () => {
    const inactiveFaq = {
      id: sampleId,
      question: 'FAQ Nonaktif Internal',
      answer: 'Belum dipublikasikan ke pengunjung.',
      category: 'Umum',
      display_order: 9,
      is_active: false,
    };

    FaqRepository.findById.mockResolvedValueOnce(inactiveFaq);
    const guestRes = await request(app).get(`/api/v1/faqs/${sampleId}`);
    expect(guestRes.status).toBe(404);

    mockAdminAuth();
    FaqRepository.findById.mockResolvedValueOnce(inactiveFaq);
    const adminRes = await request(app)
      .get(`/api/v1/faqs/${sampleId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.is_active).toBe(false);
  });

  it('POST /api/v1/faqs should enforce Admin RBAC (403), validate locked category enum (422), and create FAQ (201)', async () => {
    UserRepository.findById.mockResolvedValueOnce({
      id: 'user-uuid-1',
      email: 'user@catcafe.com',
      role: 'user',
    });
    const forbiddenRes = await request(app)
      .post('/api/v1/faqs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        question: 'Pertanyaan dari user biasa?',
        answer: 'Seharusnya ditolak karena bukan admin.',
      });
    expect(forbiddenRes.status).toBe(403);

    mockAdminAuth();
    const invalidCatRes = await request(app)
      .post('/api/v1/faqs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        question: 'Kategori bebas yang dilarang?',
        answer: 'Kategori harus sesuai enum terkunci.',
        category: 'Kategori Bebas',
      });
    expect(invalidCatRes.status).toBe(422);

    mockAdminAuth();
    FaqRepository.create.mockImplementationOnce(async (payload) => ({
      id: sampleId,
      ...payload,
    }));
    const okRes = await request(app)
      .post('/api/v1/faqs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        question: 'Bagaimana cara adopsi kucing di Bilik Kucing?',
        answer: 'Isi preferensi Step 1 lalu ajukan tiket adopsi pada Step 2.',
        category: 'Adopsi',
        display_order: 2,
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.category).toBe('Adopsi');
    expect(okRes.body.data.is_active).toBe(true);
  });

  it('PUT & DELETE /api/v1/faqs/:id should update and delete FAQ for Admin and return 404 when missing', async () => {
    mockAdminAuth();
    FaqRepository.findById.mockResolvedValueOnce({
      id: sampleId,
      question: 'Pertanyaan Lama',
      answer: 'Jawaban Lama',
      category: 'Umum',
      display_order: 1,
      is_active: true,
    });
    FaqRepository.update.mockResolvedValueOnce({
      id: sampleId,
      question: 'Pertanyaan Baru',
      answer: 'Jawaban Baru',
      category: 'Catroom',
      display_order: 1,
      is_active: true,
    });

    const updateRes = await request(app)
      .put(`/api/v1/faqs/${sampleId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ question: 'Pertanyaan Baru', category: 'Catroom' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.category).toBe('Catroom');

    mockAdminAuth();
    FaqRepository.findById.mockResolvedValueOnce({ id: sampleId });
    FaqRepository.delete.mockResolvedValueOnce(1);
    const delRes = await request(app)
      .delete(`/api/v1/faqs/${sampleId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);

    mockAdminAuth();
    FaqRepository.findById.mockResolvedValueOnce(null);
    const missingRes = await request(app)
      .delete(`/api/v1/faqs/${sampleId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(missingRes.status).toBe(404);
  });
});
