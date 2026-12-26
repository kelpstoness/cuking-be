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

    it('POST/PUT /api/v1/menus should support variants (auto-deriving lowest price, JSON string, clearing) and reject invalid payloads', async () => {
      const variants = [
        { label: 'R', price: 18000 },
        { label: 'L', price: 22000 },
      ];

      // POST with variants and omitted price -> auto-sets price to 18000
      mockAdminAuth();
      MenuRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
        variants: JSON.parse(payload.variants),
        image_urls: JSON.parse(payload.image_urls),
      }));
      const createRes = await request(app)
        .post('/api/v1/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Aren Cafe Latte',
          category: 'Coffee',
          variants,
        });
      expect(createRes.status).toBe(201);
      expect(MenuRepository.create).toHaveBeenLastCalledWith(
        expect.objectContaining({
          price: 18000,
          variants: JSON.stringify(variants),
        })
      );
      expect(createRes.body.data.price).toBe(18000);
      expect(createRes.body.data.variants).toEqual(variants);

      // POST with JSON string variants (multipart/form-data compatibility)
      mockAdminAuth();
      MenuRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleId,
        ...payload,
        variants: JSON.parse(payload.variants),
        image_urls: JSON.parse(payload.image_urls),
      }));
      const jsonStrRes = await request(app)
        .post('/api/v1/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Lychee Tea',
          category: 'Tea',
          variants: JSON.stringify([
            { label: 'L', price: 24000 },
            { label: 'R', price: 20000 },
          ]),
        });
      expect(jsonStrRes.status).toBe(201);
      expect(jsonStrRes.body.data.price).toBe(20000);

      // PUT updating variants without price -> syncs price to minimum variant price
      mockAdminAuth();
      MenuRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        name: 'Aren Cafe Latte',
        price: 18000,
        variants,
        image_urls: [],
      });
      MenuRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        variants: JSON.parse(payload.variants),
      }));
      const updatedVariants = [
        { label: 'R', price: 19000 },
        { label: 'L', price: 23000 },
      ];
      const putRes = await request(app)
        .put(`/api/v1/menus/${sampleId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ variants: updatedVariants });
      expect(putRes.status).toBe(200);
      expect(MenuRepository.update).toHaveBeenLastCalledWith(sampleId, {
        variants: JSON.stringify(updatedVariants),
        price: 19000,
      });

      // PUT clearing variants with null -> '[]'
      mockAdminAuth();
      MenuRepository.findById.mockResolvedValueOnce({
        id: sampleId,
        name: 'Aren Cafe Latte',
        price: 19000,
        variants: updatedVariants,
        image_urls: [],
      });
      MenuRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        variants: JSON.parse(payload.variants),
      }));
      const clearRes = await request(app)
        .put(`/api/v1/menus/${sampleId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ variants: null });
      expect(clearRes.status).toBe(200);
      expect(MenuRepository.update).toHaveBeenLastCalledWith(sampleId, {
        variants: '[]',
      });

      // Invalid: omitted price with empty variants -> 422
      mockAdminAuth();
      const missingPriceRes = await request(app)
        .post('/api/v1/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Lemon Mojito', category: 'Soda Based', variants: [] });
      expect(missingPriceRes.status).toBe(422);

      // Invalid: case-insensitive duplicate variant labels -> 422
      mockAdminAuth();
      const dupLabelRes = await request(app)
        .post('/api/v1/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Duplicate Tea',
          category: 'Tea',
          variants: [
            { label: 'R', price: 15000 },
            { label: 'r', price: 18000 },
          ],
        });
      expect(dupLabelRes.status).toBe(422);

      // Invalid: negative variant price -> 422
      mockAdminAuth();
      const negPriceRes = await request(app)
        .post('/api/v1/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Bad Price Tea',
          category: 'Tea',
          variants: [{ label: 'R', price: -1000 }],
        });
      expect(negPriceRes.status).toBe(422);

      // Invalid: malformed JSON string -> 422
      mockAdminAuth();
      const badJsonRes = await request(app)
        .post('/api/v1/menus')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Bad JSON Tea',
          category: 'Tea',
          variants: '[{label:broken',
        });
      expect(badJsonRes.status).toBe(422);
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

    it('PUT /api/v1/site-settings should update Cat Area HTM promo packages with linked menus, compute totals & fallback price, accept JSON string, clear fields, and reject invalid payloads', async () => {
      const menuId1 = '11111111-1111-4111-8111-111111111111';
      const menuId2 = '22222222-2222-4222-8222-222222222222';
      const missingMenuId = '33333333-3333-4333-8333-333333333333';
      const menuRows = [
        {
          id: menuId1,
          name: 'Catpuccino',
          category: 'Minuman',
          price: 28000,
          is_available: true,
          image_urls: ['https://res.cloudinary.com/demo/catpuccino.webp'],
        },
        {
          id: menuId2,
          name: 'Croissant Tuna',
          category: 'Makanan',
          price: 35000,
          is_available: true,
          image_urls: [],
        },
      ];

      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: null,
        cat_area_htm_promos: [],
        cat_area_htm_note: null,
        cat_area_max_guests: null,
      });
      MenuRepository.findByIds.mockResolvedValueOnce(menuRows);
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        cat_area_htm_promos: payload.cat_area_htm_promos
          ? JSON.parse(payload.cat_area_htm_promos)
          : [],
      }));

      const promos = [
        {
          title: 'Paket Berdua Hemat',
          htm_quantity: 2,
          price: 120000,
          note: 'Untuk 2 orang, durasi 1 jam',
          items: [
            { menu_id: menuId1, quantity: 2 },
            { menu_id: menuId2, quantity: 1 },
          ],
        },
        {
          title: 'Paket HTM + Minum',
          note: '',
          items: [{ menu_id: menuId1, quantity: 1 }],
        },
      ];
      const expectedStored = [
        {
          title: 'Paket Berdua Hemat',
          htm_quantity: 2,
          price: 120000,
          note: 'Untuk 2 orang, durasi 1 jam',
          items: [
            { menu_id: menuId1, variant_label: null, quantity: 2 },
            { menu_id: menuId2, variant_label: null, quantity: 1 },
          ],
          choice_groups: [],
        },
        {
          title: 'Paket HTM + Minum',
          htm_quantity: 1,
          price: null,
          note: null,
          items: [{ menu_id: menuId1, variant_label: null, quantity: 1 }],
          choice_groups: [],
        },
      ];

      const okRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm: 30000,
          cat_area_htm_promos: promos,
          cat_area_htm_note: 'Durasi 1 jam, promo berlaku weekday.',
          cat_area_max_guests: 6,
        });

      expect(okRes.status).toBe(200);
      expect(MenuRepository.findByIds).toHaveBeenCalledWith([menuId1, menuId2]);
      expect(SiteSettingRepository.update).toHaveBeenLastCalledWith(
        sampleId,
        expect.objectContaining({
          cat_area_htm: 30000,
          cat_area_htm_promos: JSON.stringify(expectedStored),
          cat_area_htm_note: 'Durasi 1 jam, promo berlaku weekday.',
          cat_area_max_guests: 6,
        })
      );
      expect(okRes.body.data).toMatchObject({
        cat_area_htm: 30000,
        cat_area_htm_note: 'Durasi 1 jam, promo berlaku weekday.',
        cat_area_max_guests: 6,
      });
      expect(okRes.body.data.cat_area_htm_promos).toEqual([
        {
          title: 'Paket Berdua Hemat',
          htm_quantity: 2,
          price: 120000,
          htm_total: 60000,
          items_total: 91000,
          normal_price: 151000,
          normal_price_min: 151000,
          normal_price_max: 151000,
          savings: 31000,
          savings_min: 31000,
          savings_max: 31000,
          note: 'Untuk 2 orang, durasi 1 jam',
          items: [
            {
              menu_id: menuId1,
              variant_label: null,
              quantity: 2,
              name: 'Catpuccino',
              category: 'Minuman',
              unit_price: 28000,
              subtotal: 56000,
              is_available: true,
              image_url: 'https://res.cloudinary.com/demo/catpuccino.webp',
            },
            {
              menu_id: menuId2,
              variant_label: null,
              quantity: 1,
              name: 'Croissant Tuna',
              category: 'Makanan',
              unit_price: 35000,
              subtotal: 35000,
              is_available: true,
              image_url: null,
            },
          ],
          choice_groups: [],
        },
        {
          title: 'Paket HTM + Minum',
          htm_quantity: 1,
          price: 58000,
          htm_total: 30000,
          items_total: 28000,
          normal_price: 58000,
          normal_price_min: 58000,
          normal_price_max: 58000,
          savings: 0,
          savings_min: 0,
          savings_max: 0,
          note: null,
          items: [
            {
              menu_id: menuId1,
              variant_label: null,
              quantity: 1,
              name: 'Catpuccino',
              category: 'Minuman',
              unit_price: 28000,
              subtotal: 28000,
              is_available: true,
              image_url: 'https://res.cloudinary.com/demo/catpuccino.webp',
            },
          ],
          choice_groups: [],
        },
      ]);

      // GET /api/v1/site-settings should hydrate cat_area_htm_promos via MenuRepository.findByIds
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cafe_name: 'Bilik Kucing',
        cat_area_htm: 30000,
        cat_area_htm_promos: expectedStored,
      });
      MenuRepository.findByIds.mockResolvedValueOnce(menuRows);

      const getRes = await request(app).get('/api/v1/site-settings');
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.cat_area_htm_promos[0]).toMatchObject({
        title: 'Paket Berdua Hemat',
        htm_total: 60000,
        items_total: 91000,
        normal_price: 151000,
        price: 120000,
        savings: 31000,
      });
      expect(getRes.body.data.cat_area_htm_promos[1]).toMatchObject({
        title: 'Paket HTM + Minum',
        price: 58000,
        normal_price: 58000,
        savings: 0,
      });

      // Accept JSON string (multipart/form-data compatibility)
      const jsonStringPromos = [
        {
          title: 'Paket Weekday',
          htm_quantity: 1,
          price: 25000,
          note: null,
          items: [],
          choice_groups: [],
        },
      ];
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 30000,
        cat_area_htm_promos: [],
      });
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        cat_area_htm_promos: JSON.parse(payload.cat_area_htm_promos),
      }));

      const jsonStrRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: JSON.stringify(jsonStringPromos),
        });

      expect(jsonStrRes.status).toBe(200);
      expect(SiteSettingRepository.update).toHaveBeenLastCalledWith(
        sampleId,
        expect.objectContaining({
          cat_area_htm_promos: JSON.stringify(jsonStringPromos),
        })
      );
      expect(jsonStrRes.body.data.cat_area_htm_promos).toEqual([
        {
          title: 'Paket Weekday',
          htm_quantity: 1,
          price: 25000,
          htm_total: null,
          items_total: 0,
          normal_price: null,
          normal_price_min: null,
          normal_price_max: null,
          savings: 0,
          savings_min: 0,
          savings_max: 0,
          note: null,
          items: [],
          choice_groups: [],
        },
      ]);

      // Clear nullable/array fields
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 30000,
        cat_area_htm_promos: expectedStored,
        cat_area_htm_note: 'Durasi 1 jam',
        cat_area_max_guests: 6,
      });
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        cat_area_htm_promos: JSON.parse(payload.cat_area_htm_promos),
      }));

      const clearRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: null,
          cat_area_htm_note: '',
          cat_area_max_guests: null,
        });

      expect(clearRes.status).toBe(200);
      expect(SiteSettingRepository.update).toHaveBeenLastCalledWith(
        sampleId,
        expect.objectContaining({
          cat_area_htm_promos: '[]',
          cat_area_htm_note: null,
          cat_area_max_guests: null,
        })
      );

      // Invalid: linked menu_id does not exist -> 422
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 30000,
        cat_area_htm_promos: [],
      });
      MenuRepository.findByIds.mockResolvedValueOnce([menuRows[0]]);
      const missingMenuRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket Menu Hilang',
              price: 50000,
              items: [
                { menu_id: menuId1, quantity: 1 },
                { menu_id: missingMenuId, quantity: 1 },
              ],
            },
          ],
        });
      expect(missingMenuRes.status).toBe(422);

      // Invalid: price omitted when cat_area_htm is null -> 422
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: null,
        cat_area_htm_promos: [],
      });
      const missingPriceRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [{ title: 'Paket Tanpa Harga', items: [] }],
        });
      expect(missingPriceRes.status).toBe(422);

      // Invalid: duplicate menu_id in same promo package -> 422
      mockAdminAuth();
      const dupMenuRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket Duplikat',
              price: 50000,
              items: [
                { menu_id: menuId1, quantity: 1 },
                { menu_id: menuId1, quantity: 2 },
              ],
            },
          ],
        });
      expect(dupMenuRes.status).toBe(422);

      // Invalid: negative price -> 422
      mockAdminAuth();
      const badPriceRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [{ title: 'Paket Salah', price: -5000 }],
        });
      expect(badPriceRes.status).toBe(422);

      // Invalid: quantity 0 -> 422
      mockAdminAuth();
      const badQtyRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket Qty Salah',
              price: 40000,
              items: [{ menu_id: menuId1, quantity: 0 }],
            },
          ],
        });
      expect(badQtyRes.status).toBe(422);

      // Invalid: invalid menu_id UUID -> 422
      mockAdminAuth();
      const badUuidRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket UUID Salah',
              price: 40000,
              items: [{ menu_id: 'not-a-uuid', quantity: 1 }],
            },
          ],
        });
      expect(badUuidRes.status).toBe(422);

      // Invalid: malformed JSON string -> 422
      mockAdminAuth();
      const badJsonRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: '[{title:broken',
        });
      expect(badJsonRes.status).toBe(422);
    });

    it('PUT /api/v1/site-settings should save multiple cat_area_rules, accept JSON string, allow clearing, and reject invalid items', async () => {
      const rules = [
        { title: 'Wajib Kaos Kaki', description: 'Demi kebersihan area kucing' },
        { title: 'Dilarang Mengangkat Kucing Paksa', description: '' },
      ];
      const expectedRules = [
        { title: 'Wajib Kaos Kaki', description: 'Demi kebersihan area kucing' },
        { title: 'Dilarang Mengangkat Kucing Paksa', description: null },
      ];

      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_rules: [],
      });
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        cat_area_rules: JSON.parse(payload.cat_area_rules),
      }));

      const okRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cat_area_rules: rules });

      expect(okRes.status).toBe(200);
      expect(SiteSettingRepository.update).toHaveBeenLastCalledWith(
        sampleId,
        expect.objectContaining({
          cat_area_rules: JSON.stringify(expectedRules),
        })
      );
      expect(okRes.body.data.cat_area_rules).toEqual(expectedRules);

      // Accept JSON string (multipart/form-data compatibility)
      const strRules = [{ title: 'Cuci Tangan Sebelum Masuk', description: null }];
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_rules: [],
      });
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        cat_area_rules: JSON.parse(payload.cat_area_rules),
      }));

      const strRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cat_area_rules: JSON.stringify(strRules) });

      expect(strRes.status).toBe(200);
      expect(SiteSettingRepository.update).toHaveBeenLastCalledWith(
        sampleId,
        expect.objectContaining({
          cat_area_rules: JSON.stringify(strRules),
        })
      );
      expect(strRes.body.data.cat_area_rules).toEqual(strRules);

      // Clear with null -> '[]'
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_rules: expectedRules,
      });
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        cat_area_rules: JSON.parse(payload.cat_area_rules),
      }));

      const clearRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cat_area_rules: null });

      expect(clearRes.status).toBe(200);
      expect(SiteSettingRepository.update).toHaveBeenLastCalledWith(
        sampleId,
        expect.objectContaining({
          cat_area_rules: '[]',
        })
      );

      // Invalid: missing/short title -> 422
      mockAdminAuth();
      const shortTitleRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cat_area_rules: [{ title: 'A', description: 'Terlalu pendek' }] });
      expect(shortTitleRes.status).toBe(422);

      // Invalid: malformed JSON string -> 422
      mockAdminAuth();
      const badJsonRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ cat_area_rules: '[{title:broken' });
      expect(badJsonRes.status).toBe(422);
    });

    it('PUT /api/v1/site-settings should support variant_label per menu item in cat_area_htm_promos and reject missing/duplicate variants', async () => {
      const menuId = '11111111-1111-4111-8111-111111111111';
      const menuWithVariants = {
        id: menuId,
        name: 'Aren Cafe Latte',
        category: 'Coffee',
        price: 28000,
        variants: [
          { label: 'R', price: 28000 },
          { label: 'L', price: 32000 },
        ],
        is_available: true,
        image_urls: ['https://res.cloudinary.com/demo/latte.webp'],
      };

      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 30000,
        cat_area_htm_promos: [],
      });
      MenuRepository.findByIds.mockResolvedValueOnce([menuWithVariants]);
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        cat_area_htm_promos: JSON.parse(payload.cat_area_htm_promos),
      }));

      const okRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm: 30000,
          cat_area_htm_promos: [
            {
              title: 'Paket Berdua Mix Size',
              htm_quantity: 2,
              price: 130000,
              items: [
                { menu_id: menuId, variant_label: 'l', quantity: 2 },
                { menu_id: menuId, variant_label: 'R', quantity: 1 },
              ],
            },
          ],
        });

      expect(okRes.status).toBe(200);
      expect(okRes.body.data.cat_area_htm_promos).toEqual([
        {
          title: 'Paket Berdua Mix Size',
          htm_quantity: 2,
          price: 130000,
          htm_total: 60000,
          items_total: 92000,
          normal_price: 152000,
          normal_price_min: 152000,
          normal_price_max: 152000,
          savings: 22000,
          savings_min: 22000,
          savings_max: 22000,
          note: null,
          items: [
            {
              menu_id: menuId,
              variant_label: 'L',
              quantity: 2,
              name: 'Aren Cafe Latte',
              category: 'Coffee',
              unit_price: 32000,
              subtotal: 64000,
              is_available: true,
              image_url: 'https://res.cloudinary.com/demo/latte.webp',
            },
            {
              menu_id: menuId,
              variant_label: 'R',
              quantity: 1,
              name: 'Aren Cafe Latte',
              category: 'Coffee',
              unit_price: 28000,
              subtotal: 28000,
              is_available: true,
              image_url: 'https://res.cloudinary.com/demo/latte.webp',
            },
          ],
          choice_groups: [],
        },
      ]);

      // Invalid: variant_label does not exist on menu -> 422
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 30000,
        cat_area_htm_promos: [],
      });
      MenuRepository.findByIds.mockResolvedValueOnce([menuWithVariants]);
      const missingVariantRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket Variant Salah',
              price: 60000,
              items: [{ menu_id: menuId, variant_label: 'XL', quantity: 1 }],
            },
          ],
        });
      expect(missingVariantRes.status).toBe(422);

      // Invalid: duplicate (menu_id, variant_label) case-insensitive -> 422
      mockAdminAuth();
      const dupVariantRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket Duplikat Variant',
              price: 60000,
              items: [
                { menu_id: menuId, variant_label: 'L', quantity: 1 },
                { menu_id: menuId, variant_label: 'l', quantity: 2 },
              ],
            },
          ],
        });
      expect(dupVariantRes.status).toBe(422);
    });

    it('PUT /api/v1/site-settings should support choice_groups for pick-N packages with min/max totals and validate options', async () => {
      const mojitoId = '11111111-1111-4111-8111-111111111111';
      const latteId = '22222222-2222-4222-8222-222222222222';
      const wingsId = '33333333-3333-4333-8333-333333333333';
      const pastaId = '44444444-4444-4444-8444-444444444444';
      const missingId = '55555555-5555-4555-8555-555555555555';

      const menuRows = [
        {
          id: mojitoId,
          name: 'Lemon Mojito',
          category: 'Soda Based',
          price: 15000,
          variants: [],
          is_available: true,
          image_urls: [],
        },
        {
          id: latteId,
          name: 'Vanilla Latte',
          category: 'Coffee',
          price: 20000,
          variants: [
            { label: 'R', price: 20000 },
            { label: 'L', price: 24000 },
          ],
          is_available: true,
          image_urls: ['https://res.cloudinary.com/demo/vanilla-latte.webp'],
        },
        {
          id: wingsId,
          name: 'Spicy BBQ Wings',
          category: 'Makanan',
          price: 28000,
          variants: [],
          is_available: true,
          image_urls: [],
        },
        {
          id: pastaId,
          name: 'Chilli Aglio Olio',
          category: 'Makanan',
          price: 32000,
          variants: [],
          is_available: true,
          image_urls: [],
        },
      ];

      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 30000,
        cat_area_htm_promos: [],
      });
      MenuRepository.findByIds.mockResolvedValueOnce(menuRows);
      SiteSettingRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleId,
        ...payload,
        cat_area_htm_promos: JSON.parse(payload.cat_area_htm_promos),
      }));

      const okRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm: 30000,
          cat_area_htm_promos: [
            {
              title: 'Paket Plong',
              htm_quantity: 1,
              price: 58000,
              choice_groups: [
                {
                  label: 'Minuman Pilihan',
                  pick_count: 1,
                  options: [
                    { menu_id: mojitoId },
                    { menu_id: latteId, variant_label: 'r' },
                  ],
                },
                {
                  label: 'Makanan Pilihan',
                  pick_count: 1,
                  options: [{ menu_id: wingsId }, { menu_id: pastaId }],
                },
              ],
            },
          ],
        });

      expect(okRes.status).toBe(200);
      expect(MenuRepository.findByIds).toHaveBeenLastCalledWith([
        mojitoId,
        latteId,
        wingsId,
        pastaId,
      ]);
      expect(okRes.body.data.cat_area_htm_promos).toEqual([
        {
          title: 'Paket Plong',
          htm_quantity: 1,
          price: 58000,
          htm_total: 30000,
          items_total: 0,
          normal_price: 73000,
          normal_price_min: 73000,
          normal_price_max: 82000,
          savings: 15000,
          savings_min: 15000,
          savings_max: 24000,
          note: null,
          items: [],
          choice_groups: [
            {
              label: 'Minuman Pilihan',
              pick_count: 1,
              min_subtotal: 15000,
              max_subtotal: 20000,
              options: [
                {
                  menu_id: mojitoId,
                  variant_label: null,
                  name: 'Lemon Mojito',
                  category: 'Soda Based',
                  unit_price: 15000,
                  is_available: true,
                  image_url: null,
                },
                {
                  menu_id: latteId,
                  variant_label: 'R',
                  name: 'Vanilla Latte',
                  category: 'Coffee',
                  unit_price: 20000,
                  is_available: true,
                  image_url: 'https://res.cloudinary.com/demo/vanilla-latte.webp',
                },
              ],
            },
            {
              label: 'Makanan Pilihan',
              pick_count: 1,
              min_subtotal: 28000,
              max_subtotal: 32000,
              options: [
                {
                  menu_id: wingsId,
                  variant_label: null,
                  name: 'Spicy BBQ Wings',
                  category: 'Makanan',
                  unit_price: 28000,
                  is_available: true,
                  image_url: null,
                },
                {
                  menu_id: pastaId,
                  variant_label: null,
                  name: 'Chilli Aglio Olio',
                  category: 'Makanan',
                  unit_price: 32000,
                  is_available: true,
                  image_url: null,
                },
              ],
            },
          ],
        },
      ]);

      // Invalid: empty options -> 422
      mockAdminAuth();
      const emptyOptionsRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket Kosong',
              price: 50000,
              choice_groups: [{ label: 'Minuman Pilihan', pick_count: 1, options: [] }],
            },
          ],
        });
      expect(emptyOptionsRes.status).toBe(422);

      // Invalid: duplicate option in same choice group -> 422
      mockAdminAuth();
      const dupOptionRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket Duplikat',
              price: 50000,
              choice_groups: [
                {
                  label: 'Minuman Pilihan',
                  pick_count: 1,
                  options: [
                    { menu_id: latteId, variant_label: 'R' },
                    { menu_id: latteId, variant_label: 'r' },
                  ],
                },
              ],
            },
          ],
        });
      expect(dupOptionRes.status).toBe(422);

      // Invalid: missing menu_id in choice group -> 422
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 30000,
        cat_area_htm_promos: [],
      });
      MenuRepository.findByIds.mockResolvedValueOnce([menuRows[0]]);
      const missingMenuRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket Missing Menu',
              price: 50000,
              choice_groups: [
                {
                  label: 'Minuman Pilihan',
                  pick_count: 1,
                  options: [{ menu_id: mojitoId }, { menu_id: missingId }],
                },
              ],
            },
          ],
        });
      expect(missingMenuRes.status).toBe(422);

      // Invalid: non-existent variant_label in choice group -> 422
      mockAdminAuth();
      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: sampleId,
        cat_area_htm: 30000,
        cat_area_htm_promos: [],
      });
      MenuRepository.findByIds.mockResolvedValueOnce([menuRows[1]]);
      const missingVarRes = await request(app)
        .put('/api/v1/site-settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          cat_area_htm_promos: [
            {
              title: 'Paket Missing Variant',
              price: 50000,
              choice_groups: [
                {
                  label: 'Minuman Pilihan',
                  pick_count: 1,
                  options: [{ menu_id: latteId, variant_label: 'XL' }],
                },
              ],
            },
          ],
        });
      expect(missingVarRes.status).toBe(422);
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
        'name,category,description,price,variants,is_available,is_best_seller,image_urls'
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
        rows.map((r, i) => ({
          id: `menu-id-${i}`,
          ...r,
          variants: JSON.parse(r.variants),
          image_urls: JSON.parse(r.image_urls),
        }))
      );

      const csvContent = [
        'name,category,description,price,variants,is_available,image_urls',
        'Catpuccino,Coffee,Kopi latte art kucing,,"R:18000; L:22000",true,https://images.unsplash.com/photo-1',
        'Croissant Tuna,Makanan,Croissant hangat,35000,,ya,"https://images.unsplash.com/photo-2;https://images.unsplash.com/photo-3"',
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
      expect(res.body.data.menus[0].price).toBe(18000);
      expect(res.body.data.menus[0].variants).toEqual([
        { label: 'R', price: 18000 },
        { label: 'L', price: 22000 },
      ]);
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
