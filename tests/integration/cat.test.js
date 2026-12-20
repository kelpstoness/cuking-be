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

vi.mock('../../src/repositories/cat.repository.js');
vi.mock('../../src/repositories/shelter.repository.js');
vi.mock('../../src/repositories/user.repository.js');
vi.mock('../../src/config/cloudinary.js', () => ({
  uploadImageBuffer: vi.fn().mockResolvedValue({
    url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cats/cat.webp',
    public_id: 'cat-cafe/cats/cat',
  }),
  deleteImageByUrl: vi.fn().mockResolvedValue(true),
}));

import { env } from '../../src/config/env.js';
import { CatRepository } from '../../src/repositories/cat.repository.js';
import { UserRepository } from '../../src/repositories/user.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import app from '../../src/app.js';

describe('Cat Catalog & AI Prototype Feed Integration Tests (/api/v1/cats)', () => {
  const sampleCatId = '8ce599f6-50a4-4d60-83fc-7aab98cd20c3';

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

  let originalAiSecret;
  let originalCatWebhookUrl;
  let originalInboundToken;

  beforeEach(() => {
    vi.clearAllMocks();
    originalAiSecret = env.AI_MODEL.WEBHOOK_SECRET;
    originalCatWebhookUrl = env.AI_MODEL.CAT_WEBHOOK_URL;
    originalInboundToken = env.AI_MODEL.INBOUND_TOKEN;
    env.AI_MODEL.WEBHOOK_SECRET = 'test-ai-webhook-secret';
    env.AI_MODEL.CAT_WEBHOOK_URL = '';
    env.AI_MODEL.INBOUND_TOKEN = '';
  });

  afterEach(() => {
    env.AI_MODEL.WEBHOOK_SECRET = originalAiSecret;
    env.AI_MODEL.CAT_WEBHOOK_URL = originalCatWebhookUrl;
    env.AI_MODEL.INBOUND_TOKEN = originalInboundToken;
  });

  describe('GET /api/v1/cats & GET /api/v1/cats/:idOrCode (Public)', () => {
    it('should return paginated cats list with 200', async () => {
      CatRepository.findAll.mockResolvedValueOnce({
        cats: [
          {
            id: sampleCatId,
            cat_code: 'BK001',
            name: 'Petsy',
            age_category: 'Dewasa',
            gender: 'Betina',
            status: 'Tersedia',
            photos: [],
          },
        ],
        total: 1,
      });

      const res = await request(app).get(
        '/api/v1/cats?status=Tersedia&age_category=Dewasa&sort_by=name&sort_order=desc'
      );

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].cat_code).toBe('BK001');
      expect(res.body.meta.total).toBe(1);
      expect(CatRepository.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ sortBy: 'name', sortOrder: 'desc' })
      );
    });

    it('should retrieve cat detail by UUID and by cat_code', async () => {
      CatRepository.findById.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        name: 'Petsy',
        photos: [],
      });

      const resUuid = await request(app).get(`/api/v1/cats/${sampleCatId}`);
      expect(resUuid.status).toBe(200);
      expect(resUuid.body.data.cat_code).toBe('BK001');

      CatRepository.findByCatCode.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK002',
        name: 'Spot',
        photos: [],
      });

      const resCode = await request(app).get('/api/v1/cats/bk002');
      expect(resCode.status).toBe(200);
      expect(resCode.body.data.name).toBe('Spot');
    });
  });

  describe('GET /api/v1/cats/ai-feed (AI Model Secret Protected)', () => {
    it('should return 401 when x-ai-webhook-secret is missing or invalid', async () => {
      const resMissing = await request(app).get('/api/v1/cats/ai-feed');
      expect(resMissing.status).toBe(401);

      const resInvalid = await request(app)
        .get('/api/v1/cats/ai-feed')
        .set('x-ai-webhook-secret', 'wrong-secret');
      expect(resInvalid.status).toBe(401);
    });

    it('should return Data Dictionary formatted cats feed with valid secret', async () => {
      CatRepository.findForAiFeed.mockResolvedValueOnce([
        {
          id: sampleCatId,
          cat_code: 'BK001',
          name: 'Petsy',
          status: 'Tersedia',
          friendliness_score: 4,
        },
      ]);

      const res = await request(app)
        .get('/api/v1/cats/ai-feed?status=Tersedia')
        .set('x-ai-webhook-secret', 'test-ai-webhook-secret');

      expect(res.status).toBe(200);
      expect(res.body.data.total_cats).toBe(1);
      expect(res.body.data.cats[0].cat_code).toBe('BK001');
    });
  });

  describe('Admin CRUD /api/v1/cats', () => {
    it('should return 403 when normal user tries to create a cat', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        full_name: 'Normal User',
        email: 'user@catcafe.com',
        role: 'user',
      });

      const res = await request(app)
        .post('/api/v1/cats')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Spot' });

      expect(res.status).toBe(403);
    });

    it('should create cat via multipart form-data and upload photo to Cloudinary', async () => {
      mockAdminAuth();
      CatRepository.getNextCatCode.mockResolvedValueOnce('BK007');
      CatRepository.create.mockImplementationOnce(async (payload, photoUrls) => ({
        id: sampleCatId,
        ...payload,
        photos: photoUrls.map((url, idx) => ({ photo_url: url, is_primary: idx === 0 })),
      }));

      const res = await request(app)
        .post('/api/v1/cats')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('name', 'Oyen')
        .field('birth_year', '2024')
        .field('gender', 'Jantan')
        .field('weight_kg', '3,5')
        .field('story', 'Oyen adalah kucing ramah yang suka tidur siang di cat tree.')
        .field('care_needs', 'Vaksin rutin; Grooming bulanan')
        .field('req_housing', 'Rumah tapak; Apartemen')
        .field('req_care_area', 'Indoor')
        .attach('photos', Buffer.from('fake-png-bytes'), {
          filename: 'oyen.png',
          contentType: 'image/png',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.cat_code).toBe('BK007');
      expect(res.body.data.weight_kg).toBe(3.5);
      expect(res.body.data.sync_event.event).toBe('cat.created');
    });

    it('should return 422 if YEAR(deceased_date) < birth_year', async () => {
      mockAdminAuth();

      const res = await request(app)
        .post('/api/v1/cats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Oyen',
          birth_year: 2024,
          gender: 'Jantan',
          weight_kg: 3.5,
          story: 'Cerita kucing minimal sepuluh karakter panjangnya.',
          care_needs: 'Vaksin rutin',
          photo_url: 'https://images.unsplash.com/photo-1573865526739-10659fec78a5',
          deceased_date: '2020-05-01',
        });

      expect(res.status).toBe(422);
    });

    it('should create cat without weight_kg (nullable) and keep omitted weight_kg untouched on PUT while allowing explicit null clear', async () => {
      mockAdminAuth();
      CatRepository.getNextCatCode.mockResolvedValueOnce('BK008');
      CatRepository.create.mockImplementationOnce(async (payload, photoUrls) => ({
        id: sampleCatId,
        ...payload,
        photos: photoUrls.map((url, idx) => ({ photo_url: url, is_primary: idx === 0 })),
      }));

      const createRes = await request(app)
        .post('/api/v1/cats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Milo',
          birth_year: 2024,
          gender: 'Jantan',
          story: 'Milo adalah kucing tenang yang senang berjemur pagi hari.',
          care_needs: 'Vaksin tahunan',
          photo_url: 'https://images.unsplash.com/photo-1573865526739-10659fec78a5',
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.weight_kg).toBeNull();

      mockAdminAuth();
      CatRepository.findById.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK008',
        birth_year: 2024,
        weight_kg: 3.2,
        status: 'Tersedia',
        photos: [],
      });
      CatRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleCatId,
        cat_code: 'BK008',
        weight_kg: 3.2,
        ...payload,
      }));

      const partialPutRes = await request(app)
        .put(`/api/v1/cats/${sampleCatId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Milo Updated' });

      expect(partialPutRes.status).toBe(200);
      expect(CatRepository.update.mock.calls[0][1].weight_kg).toBeUndefined();

      mockAdminAuth();
      CatRepository.findById.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK008',
        birth_year: 2024,
        weight_kg: 3.2,
        status: 'Tersedia',
        photos: [],
      });
      CatRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleCatId,
        cat_code: 'BK008',
        ...payload,
      }));

      const clearPutRes = await request(app)
        .put(`/api/v1/cats/${sampleCatId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ weight_kg: '' });

      expect(clearPutRes.status).toBe(200);
      expect(CatRepository.update.mock.calls[1][1].weight_kg).toBeNull();
    });

    it('should update cat status via PATCH /api/v1/cats/:id/status', async () => {
      mockAdminAuth();
      CatRepository.findById.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        birth_year: 2023,
        status: 'Tersedia',
      });
      CatRepository.update.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        status: 'Diadopsi',
        is_in_cafe: 'Tidak',
        updated_at: '2026-12-08T12:00:00.000Z',
      });

      const res = await request(app)
        .patch(`/api/v1/cats/${sampleCatId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'Diadopsi' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('Diadopsi');
      expect(res.body.data.is_in_cafe).toBe('Tidak');
      expect(res.body.data.sync_event.event).toBe('cat.status_changed');
    });

    it('should update cat details via PUT /api/v1/cats/:id and delete via DELETE /api/v1/cats/:id', async () => {
      mockAdminAuth();
      CatRepository.findById.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        birth_year: 2023,
        status: 'Tersedia',
        photo_url: 'https://images.unsplash.com/photo-1',
        photos: [],
      });
      CatRepository.update.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        name: 'Petsy Updated',
        status: 'Tersedia',
      });

      const putRes = await request(app)
        .put(`/api/v1/cats/${sampleCatId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Petsy Updated', friendliness_score: 5 });

      expect(putRes.status).toBe(200);
      expect(putRes.body.data.name).toBe('Petsy Updated');
      expect(CatRepository.update).toHaveBeenLastCalledWith(
        sampleCatId,
        expect.not.objectContaining({ photo_url: null }),
        null
      );
      expect(CatRepository.update.mock.calls[0][1]).not.toHaveProperty('photo_url');
      expect(CatRepository.update.mock.calls[0][1]).not.toHaveProperty('shelter_id');

      // Explicit empty/null photo_url should still be omitted (never violate NOT NULL),
      // while explicit empty shelter_id should clear shelter_id to null.
      mockAdminAuth();
      CatRepository.findById.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        birth_year: 2023,
        status: 'Tersedia',
        shelter_id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        photo_url: 'https://images.unsplash.com/photo-1',
        photos: [],
      });
      CatRepository.update.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        name: 'Petsy Photo Kept',
        shelter_id: null,
        status: 'Tersedia',
      });

      const emptyPhotoRes = await request(app)
        .put(`/api/v1/cats/${sampleCatId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Petsy Photo Kept', photo_url: '', shelter_id: '' });

      expect(emptyPhotoRes.status).toBe(200);
      expect(CatRepository.update.mock.calls[1][1]).not.toHaveProperty('photo_url');
      expect(CatRepository.update.mock.calls[1][1].shelter_id).toBeNull();

      mockAdminAuth();
      CatRepository.findById.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        birth_year: 2023,
        status: 'Tersedia',
        photo_url: 'https://images.unsplash.com/photo-1',
        photos: [],
      });
      CatRepository.update.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        name: 'Petsy Null Photo',
        status: 'Tersedia',
      });

      const nullPhotoRes = await request(app)
        .put(`/api/v1/cats/${sampleCatId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Petsy Null Photo', photo_url: null });

      expect(nullPhotoRes.status).toBe(200);
      expect(CatRepository.update.mock.calls[2][1]).not.toHaveProperty('photo_url');

      mockAdminAuth();
      CatRepository.findById.mockResolvedValueOnce({
        id: sampleCatId,
        cat_code: 'BK001',
        photo_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cats/cat.webp',
        photos: [],
      });
      CatRepository.delete.mockResolvedValueOnce(1);

      const delRes = await request(app)
        .delete(`/api/v1/cats/${sampleCatId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(delRes.status).toBe(200);
    });
  });
});
