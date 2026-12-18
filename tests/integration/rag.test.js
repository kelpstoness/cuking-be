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
vi.mock('../../src/repositories/rag.repository.js');

import { env } from '../../src/config/env.js';
import { UserRepository } from '../../src/repositories/user.repository.js';
import { RagRepository } from '../../src/repositories/rag.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import app from '../../src/app.js';

describe('RAG & Chatbot Knowledge Integration Tests (/api/v1/rag)', () => {
  const sampleKnowledgeId = '8ce599f6-50a4-4d60-83fc-7aab98cd20c3';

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

  let originalWebhookUrl;
  let originalWebhookSecret;
  let originalInboundToken;

  beforeEach(() => {
    vi.clearAllMocks();
    originalWebhookUrl = env.RAG.WEBHOOK_URL;
    originalWebhookSecret = env.RAG.WEBHOOK_SECRET;
    originalInboundToken = env.RAG.INBOUND_TOKEN;
    env.RAG.WEBHOOK_URL = 'https://ai.bilikkucing.test/webhook/rag';
    env.RAG.WEBHOOK_SECRET = 'test-rag-webhook-secret';
    env.RAG.INBOUND_TOKEN = 'test-chatbot-inbound-token';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
    });
  });

  afterEach(() => {
    env.RAG.WEBHOOK_URL = originalWebhookUrl;
    env.RAG.WEBHOOK_SECRET = originalWebhookSecret;
    env.RAG.INBOUND_TOKEN = originalInboundToken;
    vi.restoreAllMocks();
  });

  describe('GET /api/v1/rag/documents (AI Service Feed - RAG_WEBHOOK_SECRET)', () => {
    it('should return 401 when x-rag-webhook-secret header is missing or invalid', async () => {
      const resMissing = await request(app).get('/api/v1/rag/documents');
      expect(resMissing.status).toBe(401);

      const resInvalid = await request(app)
        .get('/api/v1/rag/documents')
        .set('x-rag-webhook-secret', 'wrong-secret');
      expect(resInvalid.status).toBe(401);
    });

    it('should return clean aggregated documents and strip HTML from articles', async () => {
      RagRepository.getRagSourcesData.mockResolvedValueOnce({
        siteSettings: [
          {
            id: 'set-1',
            cafe_name: 'Bilik Kucing',
            tagline: 'Cat Cafe & Eatery',
            address: 'Depok',
            opening_hours: '10.00 - 21.00',
            whatsapp_number: '6281234567890',
            updated_at: '2026-11-30T10:00:00.000Z',
          },
        ],
        knowledge: [
          {
            id: sampleKnowledgeId,
            title: 'Aturan Catroom',
            category: 'Aturan Kafe',
            content: 'Wajib lepas sepatu dan cuci tangan.',
            tags: ['catroom'],
            source_type: 'manual',
            updated_at: '2026-11-30T10:00:00.000Z',
          },
        ],
        menus: [
          {
            id: 'menu-1',
            name: 'Catpuccino',
            category: 'Minuman',
            description: 'Latte art kucing',
            price: 28000,
            is_available: true,
            updated_at: '2026-11-30T10:00:00.000Z',
          },
        ],
        promos: [],
        shelters: [],
        articles: [
          {
            id: 'art-1',
            title: 'Tips Merawat Kitten',
            slug: 'tips-merawat-kitten',
            category: 'Perawatan',
            excerpt: 'Ringkasan tips',
            content: '<p>Berikan <strong>makanan khusus kitten</strong>.</p>',
            published_at: '2026-11-30T10:00:00.000Z',
            updated_at: '2026-11-30T10:00:00.000Z',
          },
        ],
      });

      const res = await request(app)
        .get('/api/v1/rag/documents')
        .set('x-rag-webhook-secret', 'test-rag-webhook-secret');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.total_documents).toBe(4);
      const articleDoc = res.body.data.documents.find((d) => d.source === 'articles');
      expect(articleDoc.content).not.toContain('<p>');
      expect(articleDoc.content).toContain('Berikan makanan khusus kitten .');
    });

    it('should include formatted faqs documents when sources=faqs is requested', async () => {
      RagRepository.getRagSourcesData.mockResolvedValueOnce({
        siteSettings: [],
        knowledge: [],
        menus: [],
        promos: [],
        shelters: [],
        articles: [],
        faqs: [
          {
            id: 'faq-uuid-1',
            question: 'Apakah wajib reservasi sebelum datang?',
            answer: 'Disarankan reservasi terutama saat akhir pekan.',
            category: 'Kafe & Reservasi',
            display_order: 1,
            updated_at: '2026-12-17T10:00:00.000Z',
          },
        ],
      });

      const res = await request(app)
        .get('/api/v1/rag/documents?sources=faqs')
        .set('x-rag-webhook-secret', 'test-rag-webhook-secret');

      expect(res.status).toBe(200);
      expect(res.body.data.sources_included).toEqual(['faqs']);
      expect(res.body.data.total_documents).toBe(1);
      expect(res.body.data.documents[0]).toMatchObject({
        doc_id: 'faqs:faq-uuid-1',
        source: 'faqs',
        title: 'FAQ (Kafe & Reservasi): Apakah wajib reservasi sebelum datang?',
      });
      expect(res.body.data.documents[0].content).toContain('Disarankan reservasi');
    });

    it('should include formatted cats documents when sources=cats is requested', async () => {
      RagRepository.getRagSourcesData.mockResolvedValueOnce({
        siteSettings: [],
        knowledge: [],
        menus: [],
        promos: [],
        shelters: [],
        articles: [],
        faqs: [],
        cats: [
          {
            id: 'cat-uuid-1',
            cat_code: 'BK001',
            name: 'Petsy',
            birth_year: 2023,
            age_category: 'Dewasa',
            gender: 'Betina',
            weight_kg: 3.5,
            story: 'Petsy sangat ramah dan suka bermain.',
            care_needs: 'Vaksin rutin',
            status: 'Tersedia',
            req_housing: 'Rumah tapak; Apartemen',
            req_care_area: 'Indoor',
            compatible_with_cats: 'Ya',
            requires_cat_companion: 'Tidak',
            compatible_with_kids: 'Ya',
            req_experience: 'Berpengalaman',
            friendliness_score: 4,
            energy_level: 'Tinggi',
            needs_regular_play: 'Ya',
            is_in_cafe: 'Ya',
            shelter_name: 'Rumah Singgah Kucing Bandung',
            updated_at: '2026-12-17T10:00:00.000Z',
          },
        ],
      });

      const res = await request(app)
        .get('/api/v1/rag/documents?sources=cats')
        .set('x-rag-webhook-secret', 'test-rag-webhook-secret');

      expect(res.status).toBe(200);
      expect(res.body.data.sources_included).toEqual(['cats']);
      expect(res.body.data.total_documents).toBe(1);
      expect(res.body.data.documents[0]).toMatchObject({
        doc_id: 'cats:cat-uuid-1',
        source: 'cats',
        title: 'Kucing Bilik Kucing: Petsy (BK001)',
        metadata: expect.objectContaining({
          cat_code: 'BK001',
          status: 'Tersedia',
          is_in_cafe: 'Ya',
        }),
      });
      expect(res.body.data.documents[0].content).toContain('Status Adopsi: Tersedia.');
      expect(res.body.data.documents[0].content).toContain('Rumah Singgah Kucing Bandung');

      RagRepository.getRagSourcesData.mockResolvedValueOnce({
        siteSettings: [],
        knowledge: [],
        menus: [],
        promos: [],
        shelters: [],
        articles: [],
        faqs: [],
        cats: [
          {
            id: 'cat-uuid-2',
            cat_code: 'BK002',
            name: 'Milo',
            birth_year: 2024,
            age_category: 'Remaja',
            gender: 'Jantan',
            weight_kg: null,
            story: 'Milo kucing tenang.',
            care_needs: 'Vaksin',
            status: 'Tersedia',
            req_housing: 'Rumah tapak',
            req_care_area: 'Indoor',
            compatible_with_cats: 'Ya',
            requires_cat_companion: 'Tidak',
            compatible_with_kids: 'Ya',
            req_experience: 'Pemula',
            friendliness_score: 4,
            energy_level: 'Rendah',
            needs_regular_play: 'Tidak',
            is_in_cafe: 'Ya',
            shelter_name: null,
            updated_at: '2026-12-17T10:00:00.000Z',
          },
        ],
      });

      const nullWeightRes = await request(app)
        .get('/api/v1/rag/documents?sources=cats')
        .set('x-rag-webhook-secret', 'test-rag-webhook-secret');

      expect(nullWeightRes.status).toBe(200);
      expect(nullWeightRes.body.data.documents[0].content).not.toContain('Berat: null');
    });
  });

  describe('POST /api/v1/rag/knowledge (Admin Only + Webhook)', () => {
    it('should return 403 when non-admin tries to create knowledge', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        email: 'user@catcafe.com',
        role: 'user',
      });

      const res = await request(app)
        .post('/api/v1/rag/knowledge')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          title: 'Aturan Baru',
          content: 'Isi aturan baru untuk chatbot.',
        });

      expect(res.status).toBe(403);
    });

    it('should create manual knowledge and dispatch knowledge.created webhook with CHATBOT_INBOUND_TOKEN', async () => {
      mockAdminAuth();
      RagRepository.create.mockResolvedValueOnce({
        id: sampleKnowledgeId,
        title: 'Peraturan Catroom',
        category: 'Aturan Kafe',
        content: 'Wajib cuci tangan sebelum menyentuh kucing.',
        tags: ['catroom', 'aturan'],
        source_type: 'manual',
        source_filename: null,
        is_active: true,
        updated_at: '2026-11-30T10:00:00.000Z',
      });

      const res = await request(app)
        .post('/api/v1/rag/knowledge')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Peraturan Catroom',
          category: 'Aturan Kafe',
          content: 'Wajib cuci tangan sebelum menyentuh kucing.',
          tags: ['catroom', 'aturan'],
        });

      expect(res.status).toBe(201);
      expect(res.body.data.id).toBe(sampleKnowledgeId);
      expect(res.body.data.sync_event.event).toBe('knowledge.created');
      expect(res.body.data.sync_event.knowledge_id).toBe(sampleKnowledgeId);
      expect(res.body.data.sync_event.event_id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      );

      expect(globalThis.fetch).toHaveBeenCalledWith(
        'https://ai.bilikkucing.test/webhook/rag',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'x-rag-webhook-secret': 'test-rag-webhook-secret',
            Authorization: 'Bearer test-chatbot-inbound-token',
          }),
        })
      );
    });

    it('should accept .md file upload and store extracted text with source_type file_upload', async () => {
      mockAdminAuth();
      RagRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleKnowledgeId,
        ...payload,
        tags: JSON.parse(payload.tags),
        updated_at: '2026-11-30T10:00:00.000Z',
      }));

      const res = await request(app)
        .post('/api/v1/rag/knowledge')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('title', 'Panduan Adopsi Dari File')
        .field('category', 'Panduan Adopsi')
        .attach('file', Buffer.from('# Panduan Adopsi\nCalon adopter wajib isi Step 1 dan Step 2.'), {
          filename: 'panduan.md',
          contentType: 'text/markdown',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.source_type).toBe('file_upload');
      expect(res.body.data.source_filename).toBe('panduan.md');
      expect(res.body.data.content).toContain('Calon adopter wajib isi Step 1 dan Step 2.');
    });
  });

  describe('PUT & DELETE /api/v1/rag/knowledge/:id (Admin Only + Webhook)', () => {
    it('PUT /api/v1/rag/knowledge/:id should update knowledge and emit knowledge.updated', async () => {
      mockAdminAuth();
      RagRepository.findById.mockResolvedValueOnce({
        id: sampleKnowledgeId,
        title: 'Old Title',
        updated_by: 'admin-uuid-1',
      });
      RagRepository.update.mockResolvedValueOnce({
        id: sampleKnowledgeId,
        title: 'Updated Title',
        category: 'FAQ & Umum',
        content: 'Konten terbaru untuk RAG.',
        updated_at: '2026-11-30T11:00:00.000Z',
      });

      const res = await request(app)
        .put(`/api/v1/rag/knowledge/${sampleKnowledgeId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Updated Title', category: 'FAQ & Umum' });

      expect(res.status).toBe(200);
      expect(res.body.data.sync_event.event).toBe('knowledge.updated');
      expect(res.body.data.sync_event.knowledge_id).toBe(sampleKnowledgeId);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });

    it('DELETE /api/v1/rag/knowledge/:id should delete knowledge and emit knowledge.deleted', async () => {
      mockAdminAuth();
      RagRepository.findById.mockResolvedValueOnce({
        id: sampleKnowledgeId,
        title: 'To Delete',
      });
      RagRepository.delete.mockResolvedValueOnce(1);

      const res = await request(app)
        .delete(`/api/v1/rag/knowledge/${sampleKnowledgeId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.deleted_id).toBe(sampleKnowledgeId);
      expect(res.body.data.sync_event.event).toBe('knowledge.deleted');
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });
  });
});
