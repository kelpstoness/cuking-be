import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MenuService } from '../../src/services/menu.service.js';
import { PromoService } from '../../src/services/promo.service.js';
import { ArticleService, generateSlug } from '../../src/services/article.service.js';
import { SiteSettingService } from '../../src/services/siteSetting.service.js';
import { MenuRepository } from '../../src/repositories/menu.repository.js';
import { PromoRepository } from '../../src/repositories/promo.repository.js';
import { ArticleRepository } from '../../src/repositories/article.repository.js';
import { SiteSettingRepository } from '../../src/repositories/siteSetting.repository.js';
import { uploadImageBuffer, deleteImageByUrl } from '../../src/config/cloudinary.js';

vi.mock('../../src/repositories/menu.repository.js');
vi.mock('../../src/repositories/promo.repository.js');
vi.mock('../../src/repositories/article.repository.js');
vi.mock('../../src/repositories/siteSetting.repository.js');
vi.mock('../../src/config/cloudinary.js', () => ({
  uploadImageBuffer: vi.fn(),
  deleteImageByUrl: vi.fn(),
}));
vi.mock('../../src/config/redis.js', () => ({
  redis: {
    status: 'ready',
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    del: vi.fn().mockResolvedValue(1),
  },
}));

describe('CMS Services Unit Tests (Menus, Promos, Articles, SiteSettings)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('MenuService', () => {
    it('should upload multiple menu images and save image_urls list', async () => {
      uploadImageBuffer
        .mockResolvedValueOnce({ url: 'https://res.cloudinary.com/demo/menu1.webp' })
        .mockResolvedValueOnce({ url: 'https://res.cloudinary.com/demo/menu2.webp' });

      MenuRepository.create.mockImplementationOnce(async (payload) => ({
        id: 'menu-uuid-1',
        ...payload,
        image_urls: JSON.parse(payload.image_urls),
      }));

      const res = await MenuService.createMenu(
        {
          name: 'Catpuccino',
          category: 'Minuman',
          price: 28000,
        },
        [Buffer.from('img1'), Buffer.from('img2')]
      );

      expect(uploadImageBuffer).toHaveBeenCalledTimes(2);
      expect(res.image_urls).toEqual([
        'https://res.cloudinary.com/demo/menu1.webp',
        'https://res.cloudinary.com/demo/menu2.webp',
      ]);
    });

    it('should delete all menu images from Cloudinary on deleteMenu', async () => {
      MenuRepository.findById.mockResolvedValueOnce({
        id: 'menu-uuid-1',
        image_urls: ['https://res.cloudinary.com/demo/m1.webp', 'https://res.cloudinary.com/demo/m2.webp'],
      });
      MenuRepository.delete.mockResolvedValueOnce(1);

      await MenuService.deleteMenu('menu-uuid-1');

      expect(deleteImageByUrl).toHaveBeenCalledTimes(2);
    });
  });

  describe('PromoService', () => {
    it('should create promo with image_urls list', async () => {
      uploadImageBuffer.mockResolvedValueOnce({ url: 'https://res.cloudinary.com/demo/promo1.webp' });
      PromoRepository.create.mockImplementationOnce(async (payload) => ({
        id: 'promo-uuid-1',
        ...payload,
        image_urls: JSON.parse(payload.image_urls),
      }));

      const promo = await PromoService.createPromo(
        {
          title: 'Promo Akhir Tahun',
          start_date: '2026-12-01',
          end_date: '2026-12-31',
        },
        [Buffer.from('promo-img')]
      );

      expect(promo.image_urls).toEqual(['https://res.cloudinary.com/demo/promo1.webp']);
    });
  });

  describe('ArticleService', () => {
    it('should generate clean SEO slug and auto-set published_at when Published', async () => {
      expect(generateSlug('Cara Merawat Kitten Baru Adopsi!')).toBe(
        'cara-merawat-kitten-baru-adopsi'
      );

      ArticleRepository.findBySlug.mockResolvedValueOnce(null);
      ArticleRepository.create.mockImplementationOnce(async (payload) => ({
        id: 'article-uuid-1',
        ...payload,
        image_urls: JSON.parse(payload.image_urls),
      }));

      const article = await ArticleService.createArticle(
        {
          title: 'Cara Merawat Kitten Baru Adopsi!',
          category: 'Perawatan',
          content: 'Konten edukasi perawatan kitten baru adopsi di rumah.',
          status: 'Published',
          image_urls: ['https://res.cloudinary.com/demo/art1.webp'],
        },
        [],
        'admin-uuid-1'
      );

      expect(article.slug).toBe('cara-merawat-kitten-baru-adopsi');
      expect(article.published_at).toBeTruthy();
      expect(article.image_urls).toEqual(['https://res.cloudinary.com/demo/art1.webp']);
    });

    it('should allow slug changes on Draft articles but lock slug after publish', async () => {
      ArticleRepository.findById.mockResolvedValueOnce({
        id: 'art-draft-1',
        title: 'Judul Awal Draft',
        slug: 'judul-awal-draft',
        status: 'Draft',
        published_at: null,
        image_urls: [],
      });
      ArticleRepository.findBySlug.mockResolvedValueOnce(null);
      ArticleRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: 'art-draft-1',
        ...payload,
      }));

      const updatedDraft = await ArticleService.updateArticle('art-draft-1', {
        title: 'Judul Baru Draft',
      });
      expect(updatedDraft.slug).toBe('judul-baru-draft');

      // Published article keeps slug when title changes or same slug is re-sent
      ArticleRepository.findById.mockResolvedValueOnce({
        id: 'art-pub-1',
        title: 'Panduan Adopsi',
        slug: 'panduan-adopsi',
        status: 'Published',
        published_at: '2026-12-01T10:00:00.000Z',
        image_urls: [],
      });
      ArticleRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: 'art-pub-1',
        slug: 'panduan-adopsi',
        ...payload,
      }));

      const updatedPublished = await ArticleService.updateArticle('art-pub-1', {
        title: 'Panduan Adopsi Edisi 2026',
        slug: 'panduan-adopsi',
      });
      expect(ArticleRepository.update).toHaveBeenLastCalledWith('art-pub-1', {
        title: 'Panduan Adopsi Edisi 2026',
      });
      expect(updatedPublished.slug).toBe('panduan-adopsi');

      // Changing slug explicitly after publish returns 400
      ArticleRepository.findById.mockResolvedValueOnce({
        id: 'art-pub-1',
        title: 'Panduan Adopsi',
        slug: 'panduan-adopsi',
        status: 'Published',
        published_at: '2026-12-01T10:00:00.000Z',
        image_urls: [],
      });

      await expect(
        ArticleService.updateArticle('art-pub-1', { slug: 'slug-baru-lain' })
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('SiteSettingService', () => {
    it('should initialize default settings if table is empty', async () => {
      SiteSettingRepository.getFirst.mockResolvedValueOnce(null);
      SiteSettingRepository.create.mockImplementationOnce(async (payload) => ({
        id: 'settings-uuid-1',
        ...payload,
        hero_image_urls: [],
      }));

      const settings = await SiteSettingService.getSettings();

      expect(SiteSettingRepository.create).toHaveBeenCalledTimes(1);
      expect(settings.cafe_name).toContain('Bilik Kucing');
    });
  });
});
