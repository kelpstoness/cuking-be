import sanitizeHtml from 'sanitize-html';
import { ArticleRepository } from '../repositories/article.repository.js';
import { redis } from '../config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../config/cloudinary.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { ErrorCode } from '../constants/errorCodes.js';
import { logger } from '../utils/logger.js';
import { RagService } from './rag.service.js';

const CACHE_KEY_PREFIX = 'article:detail:';
const CACHE_TTL = 300; // 5 minutes
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const normalizeBuffers = (fileOrBuffers) => {
  if (!fileOrBuffers) return [];
  if (Buffer.isBuffer(fileOrBuffers)) return [fileOrBuffers];
  if (Array.isArray(fileOrBuffers)) return fileOrBuffers.filter((b) => Buffer.isBuffer(b));
  return [];
};

export const generateSlug = (text) => {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
};

const ARTICLE_HTML_ALLOWED_TAGS = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'hr',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'mark',
  'sub',
  'sup',
  'blockquote',
  'code',
  'pre',
  'ul',
  'ol',
  'li',
  'span',
  'div',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'a',
  'figure',
  'figcaption',
  'img',
];

const isAllowedArticleImageUrl = (rawUrl) => {
  try {
    const parsed = new URL(String(rawUrl || ''));
    return parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com';
  } catch {
    return false;
  }
};

export const extractCloudinaryContentImageUrls = (html) => {
  if (!html || typeof html !== 'string') return [];
  const urls = new Set();
  const regex = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const candidate = (match[1] || match[2] || '').trim();
    if (isAllowedArticleImageUrl(candidate)) {
      urls.add(candidate);
    }
  }
  return Array.from(urls);
};

export const sanitizeArticleContent = (rawHtml) => {
  return sanitizeHtml(String(rawHtml || ''), {
    allowedTags: ARTICLE_HTML_ALLOWED_TAGS,
    allowedAttributes: {
      '*': ['class'],
      a: ['href', 'name', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: {
      img: ['https'],
    },
    allowProtocolRelative: false,
    exclusiveFilter: (frame) => {
      if (frame.tag === 'img') {
        return !isAllowedArticleImageUrl(frame.attribs?.src);
      }
      return false;
    },
    transformTags: {
      a: (tagName, attribs) => {
        if (attribs.target === '_blank') {
          const tokens = new Set(String(attribs.rel || '').split(/\s+/).filter(Boolean));
          tokens.add('noopener');
          tokens.add('noreferrer');
          return {
            tagName,
            attribs: {
              ...attribs,
              rel: Array.from(tokens).join(' '),
            },
          };
        }
        return { tagName, attribs };
      },
    },
  }).trim();
};

const validateAndSanitizeContent = (rawHtml) => {
  const sanitized = sanitizeArticleContent(rawHtml);
  const plainText = sanitizeHtml(sanitized, { allowedTags: [], allowedAttributes: {} }).trim();
  if (!sanitized || (plainText.length < 10 && !/<img\b/i.test(sanitized))) {
    throw new AppError(
      'Article content must be at least 10 characters after HTML sanitization',
      HttpStatus.BAD_REQUEST
    );
  }
  return sanitized;
};

export class ArticleService {
  /**
   * Get paginated articles
   */
  static async getArticles({ page = 1, limit = 10, category, status, search, tag } = {}) {
    const offset = (page - 1) * limit;
    const { articles, total } = await ArticleRepository.findAll({
      limit,
      offset,
      category,
      status,
      search,
      tag,
    });

    return {
      articles,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get article by UUID or Slug (with Redis Cache-Aside)
   */
  static async getArticleByIdOrSlug(idOrSlug, { includeDraft = false } = {}) {
    const cacheKey = `${CACHE_KEY_PREFIX}${idOrSlug}`;

    try {
      if (redis.status === 'ready') {
        const cached = await redis.get(cacheKey);
        if (cached) {
          logger.debug(`Cache hit for key: ${cacheKey}`);
          const parsed = JSON.parse(cached);
          if (!includeDraft && parsed.status !== 'Published') {
            throw new AppError('Article not found', HttpStatus.NOT_FOUND);
          }
          return parsed;
        }
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.warn(`Redis get article error: ${err.message}`);
    }

    const isUuid = UUID_REGEX.test(idOrSlug);
    const article = isUuid
      ? await ArticleRepository.findById(idOrSlug)
      : await ArticleRepository.findBySlug(idOrSlug);

    if (!article || (!includeDraft && article.status !== 'Published')) {
      throw new AppError('Article not found', HttpStatus.NOT_FOUND);
    }

    try {
      if (redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(article), 'EX', CACHE_TTL);
      }
    } catch (err) {
      logger.warn(`Redis set article error: ${err.message}`);
    }

    return article;
  }

  /**
   * Build unique slug from title or provided slug
   */
  static async ensureUniqueSlug(rawSlugOrTitle, excludeId = null) {
    const baseSlug = generateSlug(rawSlugOrTitle) || `artikel-${Date.now()}`;
    let candidate = baseSlug;
    let counter = 1;

    while (true) {
      const existing = await ArticleRepository.findBySlug(candidate);
      if (!existing || (excludeId && existing.id === excludeId)) {
        return candidate;
      }
      counter += 1;
      candidate = `${baseSlug}-${counter}`;
    }
  }

  /**
   * Create a new article
   */
  static async createArticle(articleData, fileOrBuffers, authorId = null) {
    const buffers = normalizeBuffers(fileOrBuffers);
    let imageUrls = Array.isArray(articleData.image_urls) ? [...articleData.image_urls] : [];

    if (buffers.length > 0) {
      const uploaded = await Promise.all(
        buffers.map((buf) =>
          uploadImageBuffer(buf, {
            folder: 'cat-cafe/articles',
            transformation: [{ width: 1400, height: 900, crop: 'limit' }, { quality: 'auto' }],
          })
        )
      );
      imageUrls = uploaded.map((u) => u.url);
    }

    const sanitizedContent = validateAndSanitizeContent(articleData.content);
    const slug = await this.ensureUniqueSlug(articleData.slug || articleData.title);
    const status = articleData.status || 'Draft';
    const publishedAt = status === 'Published' ? new Date().toISOString() : null;
    const tags = Array.isArray(articleData.tags) ? articleData.tags : [];

    const created = await ArticleRepository.create({
      ...articleData,
      content: sanitizedContent,
      author_id: authorId,
      slug,
      status,
      published_at: publishedAt,
      image_urls: JSON.stringify(imageUrls),
      focus_keyword: articleData.focus_keyword ?? null,
      tags: JSON.stringify(tags),
      is_noindex: Boolean(articleData.is_noindex),
    });

    if (created.status === 'Published') {
      void RagService.dispatchKnowledgeWebhook({
        event: 'knowledge.created',
        source: 'articles',
        knowledgeId: created.id,
        updatedAt: created.updated_at,
      });
    }

    return created;
  }

  /**
   * Update article by ID
   */
  static async updateArticle(id, updateData, fileOrBuffers) {
    const existing = await ArticleRepository.findById(id);
    if (!existing) {
      throw new AppError('Article not found', HttpStatus.NOT_FOUND);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const payload = { ...updateData };
    let oldImagesToDelete = [];

    const isSlugLocked = existing.status === 'Published' || Boolean(existing.published_at);
    if (isSlugLocked) {
      if (updateData.slug && generateSlug(updateData.slug) !== existing.slug) {
        throw new AppError(
          'Article slug cannot be changed after the article has been published to preserve SEO links',
          HttpStatus.BAD_REQUEST,
          null,
          ErrorCode.SLUG_LOCKED
        );
      }
      delete payload.slug;
    } else if (updateData.slug || updateData.title) {
      const sourceForSlug = updateData.slug || updateData.title;
      if (updateData.slug || generateSlug(updateData.title) !== existing.slug) {
        payload.slug = await this.ensureUniqueSlug(sourceForSlug, id);
      }
    }

    if (updateData.status === 'Published' && !existing.published_at) {
      payload.published_at = new Date().toISOString();
    }

    if (updateData.content !== undefined) {
      payload.content = validateAndSanitizeContent(updateData.content);
    }

    if (Array.isArray(updateData.tags)) {
      payload.tags = JSON.stringify(updateData.tags);
    }

    if (buffers.length > 0) {
      const uploaded = await Promise.all(
        buffers.map((buf) =>
          uploadImageBuffer(buf, {
            folder: 'cat-cafe/articles',
            transformation: [{ width: 1400, height: 900, crop: 'limit' }, { quality: 'auto' }],
          })
        )
      );
      payload.image_urls = JSON.stringify(uploaded.map((u) => u.url));
      oldImagesToDelete = Array.isArray(existing.image_urls) ? existing.image_urls : [];
    } else if (Array.isArray(updateData.image_urls)) {
      payload.image_urls = JSON.stringify(updateData.image_urls);
    }

    const updated = await ArticleRepository.update(id, payload);

    for (const oldUrl of oldImagesToDelete) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id, existing.slug, updated?.slug);

    if (updated?.status === 'Published') {
      void RagService.dispatchKnowledgeWebhook({
        event: 'knowledge.updated',
        source: 'articles',
        knowledgeId: updated.id,
        updatedAt: updated.updated_at,
      });
    } else if (existing.status === 'Published') {
      void RagService.dispatchKnowledgeWebhook({
        event: 'knowledge.deleted',
        source: 'articles',
        knowledgeId: id,
      });
    }

    return updated;
  }

  /**
   * Replace article image list via Cloudinary
   */
  static async updateArticleImages(id, fileOrBuffers) {
    const existing = await ArticleRepository.findById(id);
    if (!existing) {
      throw new AppError('Article not found', HttpStatus.NOT_FOUND);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const oldImages = Array.isArray(existing.image_urls) ? existing.image_urls : [];

    const uploaded = await Promise.all(
      buffers.map((buf) =>
        uploadImageBuffer(buf, {
          folder: 'cat-cafe/articles',
          transformation: [{ width: 1400, height: 900, crop: 'limit' }, { quality: 'auto' }],
        })
      )
    );
    const newUrls = uploaded.map((u) => u.url);

    const updated = await ArticleRepository.update(id, {
      image_urls: JSON.stringify(newUrls),
    });

    for (const oldUrl of oldImages) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id, existing.slug);

    return updated;
  }

  /**
   * Upload inline content images for article body (HTML/Markdown) to Cloudinary
   */
  static async uploadContentImages(fileOrBuffers) {
    const buffers = normalizeBuffers(fileOrBuffers);
    if (buffers.length === 0) {
      throw new AppError('Article content image file is required', HttpStatus.BAD_REQUEST);
    }

    const uploaded = await Promise.all(
      buffers.map((buf) =>
        uploadImageBuffer(buf, {
          folder: 'cat-cafe/articles/content',
          transformation: [{ width: 1200, height: 1200, crop: 'limit' }, { quality: 'auto' }],
        })
      )
    );

    return uploaded.map(({ url, public_id, width, height }) => ({
      url,
      public_id,
      width: width ?? null,
      height: height ?? null,
    }));
  }

  /**
   * Delete article and clean up Cloudinary images
   */
  static async deleteArticle(id) {
    const existing = await ArticleRepository.findById(id);
    if (!existing) {
      throw new AppError('Article not found', HttpStatus.NOT_FOUND);
    }

    await ArticleRepository.delete(id);

    const oldImages = Array.isArray(existing.image_urls) ? existing.image_urls : [];
    const contentImages = extractCloudinaryContentImageUrls(existing.content);
    const urlsToDelete = Array.from(new Set([...oldImages, ...contentImages]));
    for (const oldUrl of urlsToDelete) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id, existing.slug);

    if (existing.status === 'Published') {
      void RagService.dispatchKnowledgeWebhook({
        event: 'knowledge.deleted',
        source: 'articles',
        knowledgeId: id,
      });
    }

    return true;
  }

  static async invalidateCache(id, oldSlug, newSlug) {
    try {
      if (redis.status === 'ready') {
        const keys = [`${CACHE_KEY_PREFIX}${id}`];
        if (oldSlug) keys.push(`${CACHE_KEY_PREFIX}${oldSlug}`);
        if (newSlug && newSlug !== oldSlug) keys.push(`${CACHE_KEY_PREFIX}${newSlug}`);
        await redis.del(...keys);
      }
    } catch (err) {
      logger.warn(`Redis del article error: ${err.message}`);
    }
  }
}
