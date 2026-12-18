import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MenuService } from '../../src/services/menu.service.js';
import { PromoService } from '../../src/services/promo.service.js';
import {
  ArticleService,
  generateSlug,
  sanitizeArticleContent,
} from '../../src/services/article.service.js';
import { SiteSettingService } from '../../src/services/siteSetting.service.js';
import { RagService } from '../../src/services/rag.service.js';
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
      ).rejects.toMatchObject({ statusCode: 400, code: 'SLUG_LOCKED' });
    });

    it('should sanitize dangerous HTML, restrict img to https://res.cloudinary.com/, and keep class only', () => {
      const dirty = `
        <h2 class="article-heading" style="color:red">Judul</h2>
        <p onclick="alert(1)">Paragraf aman dengan <strong>tebal</strong>.</p>
        <script>alert("xss")</script>
        <iframe src="https://evil.com"></iframe>
        <figure class="wiki-thumb">
          <img src="https://res.cloudinary.com/demo/cat.webp" alt="Kucing" class="align-right" style="float:right" onerror="alert(2)">
          <img src="http://res.cloudinary.com/demo/http-cat.webp" alt="HttpCloudinary">
          <img src="https://evil.com/cat.jpg" alt="ExternalHost">
          <img src="https://res.cloudinary.com.evil.com/cat.jpg" alt="SpoofHost">
          <img src="javascript:alert(3)" alt="Bad">
          <img src="data:text/html,<script>alert(4)</script>" alt="BadData">
          <figcaption>Caption aman</figcaption>
        </figure>
        <table><thead><tr><th>Kolom</th></tr></thead><tbody><tr><td>Nilai</td></tr></tbody></table>
        <a href="https://bilikkucing.com" target="_blank">Link</a>
        <a href="javascript:alert(5)">BadLink</a>
      `;

      const clean = sanitizeArticleContent(dirty);

      expect(clean).not.toContain('<script');
      expect(clean).not.toContain('<iframe');
      expect(clean).not.toContain('onclick');
      expect(clean).not.toContain('onerror');
      expect(clean).not.toContain('javascript:');
      expect(clean).not.toContain('data:text/html');
      expect(clean).not.toContain('style=');
      expect(clean).not.toContain('http-cat.webp');
      expect(clean).not.toContain('evil.com');
      expect(clean).toContain('<h2 class="article-heading">Judul</h2>');
      expect(clean).toContain('<figure class="wiki-thumb">');
      expect(clean).toContain('https://res.cloudinary.com/demo/cat.webp');
      expect(clean).toContain('class="align-right"');
      expect(clean).toContain('<figcaption>Caption aman</figcaption>');
      expect(clean).toContain('<table><thead><tr><th>Kolom</th></tr></thead><tbody><tr><td>Nilai</td></tr></tbody></table>');
      expect(clean).toContain('rel="noopener noreferrer"');
    });

    it('uploadContentImages should return width and height and deleteArticle should clean up inline Cloudinary images', async () => {
      uploadImageBuffer.mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/articles/content/inline.webp',
        public_id: 'cat-cafe/articles/content/inline',
        width: 1200,
        height: 800,
      });

      const uploaded = await ArticleService.uploadContentImages([Buffer.from('inline-img')]);
      expect(uploaded).toEqual([
        {
          url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/articles/content/inline.webp',
          public_id: 'cat-cafe/articles/content/inline',
          width: 1200,
          height: 800,
        },
      ]);

      const coverUrl = 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/articles/cover.webp';
      const inlineUrl = 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/articles/content/inline.webp';
      ArticleRepository.findById.mockResolvedValueOnce({
        id: 'art-del-1',
        slug: 'artikel-hapus',
        image_urls: [coverUrl, inlineUrl],
        content: `<p>Isi artikel</p><img src="${inlineUrl}" /><img src="${inlineUrl}" /><img src="https://example.com/other.jpg" />`,
      });
      ArticleRepository.delete.mockResolvedValueOnce(1);

      await ArticleService.deleteArticle('art-del-1');

      expect(deleteImageByUrl).toHaveBeenCalledTimes(2);
      expect(deleteImageByUrl).toHaveBeenCalledWith(coverUrl);
      expect(deleteImageByUrl).toHaveBeenCalledWith(inlineUrl);
    });

    it('should reject XSS-only content and persist sanitized HTML + SEO fields on create and update', async () => {
      await expect(
        ArticleService.createArticle(
          {
            title: 'Artikel XSS Saja',
            content: '<script>alert("xss")</script>',
          },
          []
        )
      ).rejects.toMatchObject({ statusCode: 400 });

      ArticleRepository.findBySlug.mockResolvedValueOnce(null);
      ArticleRepository.create.mockImplementationOnce(async (payload) => ({
        id: 'art-seo-1',
        ...payload,
        image_urls: JSON.parse(payload.image_urls),
        tags: JSON.parse(payload.tags),
      }));

      const created = await ArticleService.createArticle(
        {
          title: 'Tips Vaksinasi Kucing',
          content: '<p>Jadwal vaksin kucing sangat penting.<script>evil()</script></p>',
          focus_keyword: 'jadwal vaksin kucing',
          tags: ['vaksin kucing', 'kesehatan'],
          is_noindex: true,
        },
        []
      );

      expect(created.content).toBe('<p>Jadwal vaksin kucing sangat penting.</p>');
      expect(created.focus_keyword).toBe('jadwal vaksin kucing');
      expect(created.tags).toEqual(['vaksin kucing', 'kesehatan']);
      expect(created.is_noindex).toBe(true);

      ArticleRepository.findById.mockResolvedValueOnce({
        id: 'art-seo-1',
        title: 'Tips Vaksinasi Kucing',
        slug: 'tips-vaksinasi-kucing',
        status: 'Draft',
        published_at: null,
        image_urls: [],
      });
      await expect(
        ArticleService.updateArticle('art-seo-1', {
          content: '<iframe src="https://evil.com"></iframe>',
        })
      ).rejects.toMatchObject({ statusCode: 400 });

      ArticleRepository.findById.mockResolvedValueOnce({
        id: 'art-seo-1',
        title: 'Tips Vaksinasi Kucing',
        slug: 'tips-vaksinasi-kucing',
        status: 'Draft',
        published_at: null,
        image_urls: [],
      });
      ArticleRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: 'art-seo-1',
        ...payload,
        tags: JSON.parse(payload.tags),
      }));

      const updated = await ArticleService.updateArticle('art-seo-1', {
        content: '<p class="lead" style="color:blue">Panduan lengkap vaksinasi kitten baru.</p>',
        focus_keyword: 'vaksin kitten',
        tags: ['vaksin', 'kitten'],
        is_noindex: false,
      });

      expect(updated.content).toBe('<p class="lead">Panduan lengkap vaksinasi kitten baru.</p>');
      expect(updated.focus_keyword).toBe('vaksin kitten');
      expect(updated.tags).toEqual(['vaksin', 'kitten']);
      expect(updated.is_noindex).toBe(false);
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

  describe('Instant RAG Webhook Triggers across CMS Services', () => {
    it('should trigger RagService.dispatchKnowledgeWebhook for Menu, Published Article (skipping Draft), and SiteSettings', async () => {
      const dispatchSpy = vi
        .spyOn(RagService, 'dispatchKnowledgeWebhook')
        .mockResolvedValue({ dispatched: false, skipped: true });

      MenuRepository.create.mockResolvedValueOnce({
        id: 'menu-rag-1',
        name: 'Cat Latte',
        updated_at: '2026-12-17T10:00:00.000Z',
      });
      await MenuService.createMenu({ name: 'Cat Latte', category: 'Minuman', price: 25000 });
      expect(dispatchSpy).toHaveBeenLastCalledWith({
        event: 'knowledge.created',
        source: 'menus',
        knowledgeId: 'menu-rag-1',
        updatedAt: '2026-12-17T10:00:00.000Z',
      });

      dispatchSpy.mockClear();
      ArticleRepository.findBySlug.mockResolvedValueOnce(null);
      ArticleRepository.create.mockResolvedValueOnce({
        id: 'art-draft-rag',
        status: 'Draft',
        image_urls: [],
        tags: [],
      });
      await ArticleService.createArticle({
        title: 'Artikel Draft Saja',
        content: '<p>Belum dipublikasikan ke pengunjung.</p>',
        status: 'Draft',
      });
      expect(dispatchSpy).not.toHaveBeenCalled();

      ArticleRepository.findBySlug.mockResolvedValueOnce(null);
      ArticleRepository.create.mockResolvedValueOnce({
        id: 'art-pub-rag',
        status: 'Published',
        image_urls: [],
        tags: [],
        updated_at: '2026-12-17T10:00:00.000Z',
      });
      await ArticleService.createArticle({
        title: 'Artikel Published',
        content: '<p>Sudah dipublikasikan dan siap diindex chatbot.</p>',
        status: 'Published',
      });
      expect(dispatchSpy).toHaveBeenLastCalledWith({
        event: 'knowledge.created',
        source: 'articles',
        knowledgeId: 'art-pub-rag',
        updatedAt: '2026-12-17T10:00:00.000Z',
      });

      SiteSettingRepository.getFirst.mockResolvedValueOnce({
        id: 'settings-1',
        hero_image_urls: [],
      });
      SiteSettingRepository.update.mockResolvedValueOnce({
        id: 'settings-1',
        cafe_name: 'Bilik Kucing Updated',
        updated_at: '2026-12-17T10:05:00.000Z',
      });
      await SiteSettingService.updateSettings({ cafe_name: 'Bilik Kucing Updated' });
      expect(dispatchSpy).toHaveBeenLastCalledWith({
        event: 'knowledge.updated',
        source: 'site_settings',
        knowledgeId: 'settings-1',
        updatedAt: '2026-12-17T10:05:00.000Z',
      });
    });
  });
});
