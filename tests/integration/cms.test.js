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
    ttl: vi.fn().mockResolvedValue(-2),
    scan: vi.fn().mockResolvedValue(['0', []]),
    call: vi.fn().mockResolvedValue([1, 1]),
    quit: vi.fn(),
  },
  checkRedisConnection: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/repositories/user.repository.js');
vi.mock('../../src/repositories/menu.repository.js');
vi.mock('../../src/repositories/promo.repository.js');
vi.mock('../../src/repositories/article.repository.js');
vi.mock('../../src/repositories/siteSetting.repository.js');
vi.mock('../../src/config/cloudinary.js', () => ({
  uploadImageBuffer: vi.fn().mockResolvedValue({
    url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cms/photo.webp',
    public_id: 'cat-cafe/cms/photo',
    width: 1200,
    height: 800,
  }),
  deleteImageByUrl: vi.fn().mockResolvedValue(true),
}));

import { UserRepository } from '../../src/repositories/user.repository.js';
import { MenuRepository } from '../../src/repositories/menu.repository.js';
import { PromoRepository } from '../../src/repositories/promo.repository.js';
import { ArticleRepository } from '../../src/repositories/article.repository.js';
import { SiteSettingRepository } from '../../src/repositories/siteSetting.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import app from '../../src/app.js';

describe('CMS Endpoints Integration Tests (/menus, /promos, /articles, /site-settings)', () => {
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

  describe('Menus (/api/v1/menus)', () => {
    it('GET /api/v1/menus should return paginated menus with image_urls list', async () => {
      MenuRepository.findAll.mockResolvedValueOnce({
        menus: [
          {
            id: sampleId,
            name: 'Catpuccino Latte',
            category: 'Minuman',
            image_urls: ['https://res.cloudinary.com/demo/catpuccino.webp'],
            price: 28000,
            is_available: true,
          },
        ],
        total: 1,
      });

      const res = await request(app).get('/api/v1/menus?category=Minuman');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data[0].image_urls).toHaveLength(1);
    });

    it('POST /api/v1/menus should create menu for Admin with 201', async () => {
      mockAdminAuth();
      MenuRepository.create.mockResolvedValueOnce({
        id: sampleId,
        name: 'Croissant Tuna Melt',
        category: 'Makanan',
        description: 'Croissant hangat isi tuna mayo',
        image_urls: ['https://res.cloudinary.com/demo/croissant.webp'],
        price: 35000,
        is_available: true,
      });

      const res = await request(app)
        .post('/api/v1/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Croissant Tuna Melt',
          category: 'Makanan',
          description: 'Croissant hangat isi tuna mayo',
          image_urls: ['https://res.cloudinary.com/demo/croissant.webp'],
          price: 35000,
        });

      expect(res.status).toBe(201);
      expect(res.body.data.name).toBe('Croissant Tuna Melt');
      expect(Array.isArray(res.body.data.image_urls)).toBe(true);
    });

    it('GET /api/v1/menus?is_best_seller=true should pass isBestSeller filter to repository', async () => {
      MenuRepository.findAll.mockResolvedValueOnce({
        menus: [
          {
            id: sampleId,
            name: 'Catpuccino',
            category: 'Minuman',
            price: 28000,
            is_available: true,
            is_best_seller: true,
          },
        ],
        total: 1,
      });

      const res = await request(app).get('/api/v1/menus?is_best_seller=true');

      expect(res.status).toBe(200);
      expect(MenuRepository.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ isBestSeller: true })
      );
      expect(res.body.data[0].is_best_seller).toBe(true);
    });

    it('POST /api/v1/menus should default is_best_seller to false and accept explicit true', async () => {
      mockAdminAuth();
      MenuRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
        image_urls: JSON.parse(payload.image_urls),
      }));

      const defaultRes = await request(app)
        .post('/api/v1/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Americano',
          category: 'Minuman',
          price: 20000,
        });

      expect(defaultRes.status).toBe(201);
      expect(defaultRes.body.data.is_best_seller).toBe(false);

      mockAdminAuth();
      MenuRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
        image_urls: JSON.parse(payload.image_urls),
      }));

      const explicitRes = await request(app)
        .post('/api/v1/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Matcha Latte',
          category: 'Minuman',
          price: 30000,
          is_best_seller: true,
        });

      expect(explicitRes.status).toBe(201);
      expect(explicitRes.body.data.is_best_seller).toBe(true);
    });

    it('PATCH /api/v1/menus/:id/best-seller should enforce Admin RBAC, toggle when omitted, accept explicit value, and return 404 if missing', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        email: 'user@catcafe.com',
        role: 'user',
      });
      const forbiddenRes = await request(app)
        .patch(`/api/v1/menus/${sampleId}/best-seller`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(forbiddenRes.status).toBe(403);

      // Toggle false -> true when body omitted
      mockAdminAuth();
      MenuRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        name: 'Catpuccino',
        is_best_seller: false,
      });
      MenuRepository.update.mockResolvedValueOnce({
        id: sampleId,
        name: 'Catpuccino',
        is_best_seller: true,
        updated_at: '2026-12-19T10:00:00.000Z',
      });

      const toggleRes = await request(app)
        .patch(`/api/v1/menus/${sampleId}/best-seller`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(toggleRes.status).toBe(200);
      expect(MenuRepository.update).toHaveBeenCalledWith(sampleId, { is_best_seller: true });
      expect(toggleRes.body.data.is_best_seller).toBe(true);

      // Explicit false override
      mockAdminAuth();
      MenuRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        name: 'Catpuccino',
        is_best_seller: true,
      });
      MenuRepository.update.mockResolvedValueOnce({
        id: sampleId,
        name: 'Catpuccino',
        is_best_seller: false,
        updated_at: '2026-12-19T10:01:00.000Z',
      });

      const explicitRes = await request(app)
        .patch(`/api/v1/menus/${sampleId}/best-seller`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ is_best_seller: false });
      expect(explicitRes.status).toBe(200);
      expect(MenuRepository.update).toHaveBeenLastCalledWith(sampleId, { is_best_seller: false });
      expect(explicitRes.body.data.is_best_seller).toBe(false);

      // Missing menu -> 404
      mockAdminAuth();
      MenuRepository.findById.mockResolvedValueOnce(null);
      const notFoundRes = await request(app)
        .patch(`/api/v1/menus/${sampleId}/best-seller`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(notFoundRes.status).toBe(404);
    });
  });

  describe('Promos (/api/v1/promos)', () => {
    it('GET /api/v1/promos should return promos list', async () => {
      PromoRepository.findAll.mockResolvedValueOnce({
        promos: [
          {
            id: sampleId,
            title: 'Diskon 20% Weekday Catroom',
            image_urls: ['https://res.cloudinary.com/demo/promo.webp'],
            start_date: '2026-01-01',
            end_date: '2026-12-31',
            is_active: true,
          },
        ],
        total: 1,
      });

      const res = await request(app).get('/api/v1/promos?active_now=true');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
    });

    it('POST /api/v1/promos should reject end_date earlier than start_date with 422', async () => {
      mockAdminAuth();

      const res = await request(app)
        .post('/api/v1/promos')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Promo Invalid Tanggal',
          start_date: '2026-12-10',
          end_date: '2026-12-01',
        });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Articles (/api/v1/articles)', () => {
    it('GET /api/v1/articles/:idOrSlug should support lookup by SEO slug', async () => {
      ArticleRepository.findBySlug.mockResolvedValueOnce({
        id: sampleId,
        title: 'Panduan Persiapan Rumah Sebelum Adopsi',
        slug: 'panduan-persiapan-rumah-sebelum-adopsi',
        category: 'Edukasi',
        image_urls: ['https://res.cloudinary.com/demo/article.webp'],
        status: 'Published',
      });

      const res = await request(app).get(
        '/api/v1/articles/panduan-persiapan-rumah-sebelum-adopsi'
      );

      expect(res.status).toBe(200);
      expect(res.body.data.slug).toBe('panduan-persiapan-rumah-sebelum-adopsi');
    });

    it('POST /api/v1/articles should create article for Admin with 201', async () => {
      mockAdminAuth();
      ArticleRepository.findBySlug.mockResolvedValueOnce(null);
      ArticleRepository.create.mockResolvedValueOnce({
        id: sampleId,
        title: 'Tips Grooming Kucing Bulu Panjang',
        slug: 'tips-grooming-kucing-bulu-panjang',
        category: 'Perawatan',
        image_urls: [],
        content: 'Isi lengkap artikel tips merawat bulu kucing panjang agar tidak kusut.',
        status: 'Published',
      });

      const res = await request(app)
        .post('/api/v1/articles')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Tips Grooming Kucing Bulu Panjang',
          category: 'Perawatan',
          content: 'Isi lengkap artikel tips merawat bulu kucing panjang agar tidak kusut.',
          status: 'Published',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.slug).toBe('tips-grooming-kucing-bulu-panjang');
    });

    it('GET /api/v1/articles should force Published for non-admins and allow Draft for Admin', async () => {
      ArticleRepository.findAll.mockResolvedValueOnce({ articles: [], total: 0 });
      const guestRes = await request(app).get('/api/v1/articles?status=Draft');
      expect(guestRes.status).toBe(200);
      expect(ArticleRepository.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'Published' })
      );

      mockAdminAuth();
      ArticleRepository.findAll.mockResolvedValueOnce({ articles: [], total: 0 });
      const adminRes = await request(app)
        .get('/api/v1/articles?status=Draft')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(ArticleRepository.findAll).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'Draft' })
      );
    });

    it('GET /api/v1/articles/:idOrSlug should hide Draft articles from non-admins (404) and allow Admin (200)', async () => {
      const draftArticle = {
        id: sampleId,
        title: 'Artikel Draft Internal',
        slug: 'artikel-draft-internal',
        status: 'Draft',
      };

      ArticleRepository.findBySlug.mockResolvedValueOnce(draftArticle);
      const guestRes = await request(app).get('/api/v1/articles/artikel-draft-internal');
      expect(guestRes.status).toBe(404);

      mockAdminAuth();
      ArticleRepository.findBySlug.mockResolvedValueOnce(draftArticle);
      const adminRes = await request(app)
        .get('/api/v1/articles/artikel-draft-internal')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.data.status).toBe('Draft');
    });

    it('POST /api/v1/articles/content-images should enforce Admin RBAC (403), validate file presence (400), and return uploaded URLs (201)', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        email: 'user@catcafe.com',
        role: 'user',
      });
      const forbiddenRes = await request(app)
        .post('/api/v1/articles/content-images')
        .set('Authorization', `Bearer ${userToken}`);
      expect(forbiddenRes.status).toBe(403);

      mockAdminAuth();
      const missingRes = await request(app)
        .post('/api/v1/articles/content-images')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(missingRes.status).toBe(400);

      mockAdminAuth();
      const okRes = await request(app)
        .post('/api/v1/articles/content-images')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('image', Buffer.from('fake-inline-article-img'), {
          filename: 'inline.png',
          contentType: 'image/png',
        });

      expect(okRes.status).toBe(201);
      expect(okRes.body.data.url).toBe(
        'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cms/photo.webp'
      );
      expect(okRes.body.data.public_id).toBe('cat-cafe/cms/photo');
      expect(okRes.body.data.width).toBe(1200);
      expect(okRes.body.data.height).toBe(800);
      expect(okRes.body.data.images).toHaveLength(1);
      expect(okRes.body.data.images[0]).toMatchObject({
        url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cms/photo.webp',
        public_id: 'cat-cafe/cms/photo',
        width: 1200,
        height: 800,
      });
    });

    it('POST /api/v1/articles should sanitize HTML content and persist SEO fields (JSON & form-data)', async () => {
      mockAdminAuth();
      ArticleRepository.findBySlug.mockResolvedValueOnce(null);
      ArticleRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
        image_urls: JSON.parse(payload.image_urls),
        tags: JSON.parse(payload.tags),
      }));

      const jsonRes = await request(app)
        .post('/api/v1/articles')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Panduan Sterilisasi Kucing',
          content: '<p class="intro">Panduan lengkap sterilisasi kucing.<script>alert(1)</script></p>',
          focus_keyword: 'sterilisasi kucing',
          tags: ['sterilisasi', 'Sterilisasi', 'kesehatan'],
          is_noindex: true,
        });

      expect(jsonRes.status).toBe(201);
      expect(jsonRes.body.data.content).toBe('<p class="intro">Panduan lengkap sterilisasi kucing.</p>');
      expect(jsonRes.body.data.focus_keyword).toBe('sterilisasi kucing');
      expect(jsonRes.body.data.tags).toEqual(['sterilisasi', 'kesehatan']);
      expect(jsonRes.body.data.is_noindex).toBe(true);

      mockAdminAuth();
      ArticleRepository.findBySlug.mockResolvedValueOnce(null);
      ArticleRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
        image_urls: JSON.parse(payload.image_urls),
        tags: JSON.parse(payload.tags),
      }));

      const formRes = await request(app)
        .post('/api/v1/articles')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('title', 'Panduan Adopsi Kucing FormData')
        .field('content', '<p style="color:red">Artikel adopsi kucing dengan formdata.</p>')
        .field('focus_keyword', 'adopsi kucing formdata')
        .field('tags', 'adopsi kucing, tips, adopsi kucing')
        .field('is_noindex', 'true');

      expect(formRes.status).toBe(201);
      expect(formRes.body.data.content).toBe('<p>Artikel adopsi kucing dengan formdata.</p>');
      expect(formRes.body.data.tags).toEqual(['adopsi kucing', 'tips']);
      expect(formRes.body.data.is_noindex).toBe(true);
    });

    it('GET /api/v1/articles?tag=adopsi+kucing should pass tag filter to repository', async () => {
      ArticleRepository.findAll.mockResolvedValueOnce({ articles: [], total: 0 });

      const res = await request(app).get('/api/v1/articles?tag=adopsi+kucing');

      expect(res.status).toBe(200);
      expect(ArticleRepository.findAll).toHaveBeenCalledWith(
        expect.objectContaining({ tag: 'adopsi kucing' })
      );
    });
  });

  describe('Site Settings (/api/v1/site-settings)', () => {
    it('GET /api/v1/site-settings should return cafe settings publicly', async () => {
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cafe_name: 'Bilik Kucing — Cat Cafe & Eatery',
        hero_image_urls: ['https://res.cloudinary.com/demo/hero1.webp'],
        address: 'Depok, Jawa Barat',
        google_maps_url: 'https://maps.google.com',
        opening_hours: '10.00 - 21.00 WIB',
        whatsapp_number: '6281234567890',
        email_contact: 'halo@bilikkucing.com',
      });

      const res = await request(app).get('/api/v1/site-settings');

      expect(res.status).toBe(200);
      expect(res.body.data.cafe_name).toContain('Bilik Kucing');
      expect(Array.isArray(res.body.data.hero_image_urls)).toBe(true);
    });

    it('PUT /api/v1/site-settings should return 403 for non-admin user', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        email: 'user@catcafe.com',
        role: 'user',
      });

      const res = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ cafe_name: 'Hacked Cafe' });

      expect(res.status).toBe(403);
    });

    it('PUT /api/v1/site-settings/logo should return 400 when missing file and 200 when uploading logo', async () => {
      mockAdminAuth();
      const missingRes = await request(app)
        .put('/api/v1/site-settings/logo')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(missingRes.status).toBe(400);

      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        logo_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/site-settings/old-logo.png',
        hero_image_urls: [],
      });
      SiteSettingRepository.update.mockResolvedValueOnce({
        id: sampleId,
        logo_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/menus/test.webp',
      });

      const okRes = await request(app)
        .put('/api/v1/site-settings/logo')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('logo', Buffer.from('fake-logo-png'), {
          filename: 'logo.png',
          contentType: 'image/png',
        });

      expect(okRes.status).toBe(200);
      expect(okRes.body.data.logo_url).toContain('https://res.cloudinary.com/');
    });

    it('PUT /api/v1/site-settings should accept logo file upload alongside settings text fields', async () => {
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        logo_url: null,
        hero_image_urls: [],
      });
      SiteSettingRepository.update.mockResolvedValueOnce({
        id: sampleId,
        cafe_name: 'Bilik Kucing Baru',
        logo_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/menus/test.webp',
      });

      const res = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .field('cafe_name', 'Bilik Kucing Baru')
        .attach('logo', Buffer.from('fake-logo-png'), {
          filename: 'logo.png',
          contentType: 'image/png',
        });

      expect(res.status).toBe(200);
      expect(SiteSettingRepository.update).toHaveBeenCalledWith(
        sampleId,
        expect.objectContaining({
          cafe_name: 'Bilik Kucing Baru',
          logo_url: expect.stringMatching(/^https:\/\/res\.cloudinary\.com\//),
        })
      );
    });

    it('PUT /api/v1/site-settings should update Cat Area HTM & max guests, allow clearing nullable fields, and reject promo > normal HTM', async () => {
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: null,
        cat_area_htm_promo: null,
        cat_area_htm_note: null,
        cat_area_max_guests: null,
      });
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
      }));

      const okRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm: 50000,
          cat_area_htm_promo: 35000,
          cat_area_htm_note: 'Durasi 1 jam, promo berlaku weekday.',
          cat_area_max_guests: 6,
        });

      expect(okRes.status).toBe(200);
      expect(okRes.body.data).toMatchObject({
        cat_area_htm: 50000,
        cat_area_htm_promo: 35000,
        cat_area_htm_note: 'Durasi 1 jam, promo berlaku weekday.',
        cat_area_max_guests: 6,
      });

      // Clear nullable fields
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 50000,
        cat_area_htm_promo: 35000,
        cat_area_htm_note: 'Durasi 1 jam',
        cat_area_max_guests: 6,
      });
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
      }));

      const clearRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promo: '',
          cat_area_htm_note: '',
          cat_area_max_guests: null,
        });

      expect(clearRes.status).toBe(200);
      expect(SiteSettingRepository.update).toHaveBeenLastCalledWith(
        sampleId,
        expect.objectContaining({
          cat_area_htm_promo: null,
          cat_area_htm_note: null,
          cat_area_max_guests: null,
        })
      );

      // Invalid: promo > normal HTM in request body -> 422
      mockAdminAuth();
      const badBodyRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm: 30000,
          cat_area_htm_promo: 45000,
        });
      expect(badBodyRes.status).toBe(422);

      // Invalid: partial update promo > existing normal HTM -> 422
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 30000,
        cat_area_htm_promo: null,
      });
      const badPartialRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promo: 45000,
        });
      expect(badPartialRes.status).toBe(422);
    });
  });

  describe('Bulk Import Excel/CSV (/menus/import, /promos/import)', () => {
    it('GET /api/v1/menus/import/template?format=csv should download CSV template for Admin', async () => {
      mockAdminAuth();

      const res = await request(app)
        .get('/api/v1/menus/import/template?format=csv')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toContain('template_import_menus_bilik_kucing.csv');
      expect(res.text).toContain(
        'name,category,description,price,is_available,is_best_seller,image_urls'
      );
    });

    it('GET /api/v1/promos/import/template?format=xlsx should download XLSX template for Admin', async () => {
      mockAdminAuth();

      const res = await request(app)
        .get('/api/v1/promos/import/template?format=xlsx')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      expect(res.headers['content-disposition']).toContain('template_import_promos_bilik_kucing.xlsx');
    });

    it('POST /api/v1/menus/import should parse CSV and bulk insert menus with 201', async () => {
      mockAdminAuth();
      MenuRepository.bulkCreate.mockImplementationOnce(async (rows) =>
        rows.map((r, i) => ({ id: `menu-id-${i}`, ...r, image_urls: JSON.parse(r.image_urls) }))
      );

      const csvContent = [
        'name,category,description,price,is_available,image_urls',
        'Catpuccino,Minuman,Kopi latte art kucing,28000,true,https://images.unsplash.com/photo-1',
        'Croissant Tuna,Makanan,Croissant hangat,35000,ya,"https://images.unsplash.com/photo-2;https://images.unsplash.com/photo-3"',
      ].join('\n');

      const res = await request(app)
        .post('/api/v1/menus/import')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('file', Buffer.from(csvContent, 'utf-8'), {
          filename: 'menus.csv',
          contentType: 'text/csv',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.imported_count).toBe(2);
      expect(res.body.data.menus[1].image_urls).toHaveLength(2);
    });

    it('POST /api/v1/promos/import should return 422 with row errors if end_date < start_date', async () => {
      mockAdminAuth();

      const csvContent = [
        'title,description,start_date,end_date,is_active',
        'Promo Salah Tanggal,Deskripsi promo,2026-12-10,2026-12-01,true',
      ].join('\n');

      const res = await request(app)
        .post('/api/v1/promos/import')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('file', Buffer.from(csvContent, 'utf-8'), {
          filename: 'promos.csv',
          contentType: 'text/csv',
        });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
    });
  });
});
