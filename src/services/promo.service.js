import { PromoRepository } from '../repositories/promo.repository.js';
import { createPromoSchema } from '../validations/promo.validation.js';
import {
  parseSpreadsheetBuffer,
  parseUrlListCell,
  parseDateCell,
  parseBooleanCell,
} from '../utils/spreadsheet.js';
import { redis } from '../config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../config/cloudinary.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';
import { RagService } from './rag.service.js';

const CACHE_KEY_PREFIX = 'promo:detail:';
const CACHE_TTL = 300; // 5 minutes

const normalizeBuffers = (fileOrBuffers) => {
  if (!fileOrBuffers) return [];
  if (Buffer.isBuffer(fileOrBuffers)) return [fileOrBuffers];
  if (Array.isArray(fileOrBuffers)) return fileOrBuffers.filter((b) => Buffer.isBuffer(b));
  return [];
};

export class PromoService {
  /**
   * Get paginated promos
   */
  static async getPromos({ page = 1, limit = 10, isActive, activeNow, search } = {}) {
    const offset = (page - 1) * limit;
    const { promos, total } = await PromoRepository.findAll({
      limit,
      offset,
      isActive,
      activeNow,
      search,
    });

    return {
      promos,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get promo by ID (with Redis Cache-Aside)
   */
  static async getPromoById(id) {
    const cacheKey = `${CACHE_KEY_PREFIX}${id}`;

    try {
      if (redis.status === 'ready') {
        const cached = await redis.get(cacheKey);
        if (cached) {
          logger.debug(`Cache hit for key: ${cacheKey}`);
          return JSON.parse(cached);
        }
      }
    } catch (err) {
      logger.warn(`Redis get promo error: ${err.message}`);
    }

    const promo = await PromoRepository.findById(id);
    if (!promo) {
      throw new AppError('Promo not found', HttpStatus.NOT_FOUND);
    }

    try {
      if (redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(promo), 'EX', CACHE_TTL);
      }
    } catch (err) {
      logger.warn(`Redis set promo error: ${err.message}`);
    }

    return promo;
  }

  /**
   * Create promo (supports image upload list or image_urls array)
   */
  static async createPromo(promoData, fileOrBuffers) {
    const buffers = normalizeBuffers(fileOrBuffers);
    let imageUrls = Array.isArray(promoData.image_urls) ? [...promoData.image_urls] : [];

    if (buffers.length > 0) {
      const uploaded = await Promise.all(
        buffers.map((buf) =>
          uploadImageBuffer(buf, {
            folder: 'cat-cafe/promos',
            transformation: [{ width: 1600, height: 900, crop: 'limit' }, { quality: 'auto' }],
          })
        )
      );
      imageUrls = uploaded.map((u) => u.url);
    }

    const created = await PromoRepository.create({
      ...promoData,
      image_urls: JSON.stringify(imageUrls),
    });

    if (created.is_active !== false) {
      void RagService.dispatchKnowledgeWebhook({
        event: 'knowledge.created',
        source: 'promos',
        knowledgeId: created.id,
        updatedAt: created.updated_at,
      });
    }

    return created;
  }

  /**
   * Update promo by ID
   */
  static async updatePromo(id, updateData, fileOrBuffers) {
    const existing = await PromoRepository.findById(id);
    if (!existing) {
      throw new AppError('Promo not found', HttpStatus.NOT_FOUND);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const payload = { ...updateData };
    let oldImagesToDelete = [];

    if (buffers.length > 0) {
      const uploaded = await Promise.all(
        buffers.map((buf) =>
          uploadImageBuffer(buf, {
            folder: 'cat-cafe/promos',
            transformation: [{ width: 1600, height: 900, crop: 'limit' }, { quality: 'auto' }],
          })
        )
      );
      payload.image_urls = JSON.stringify(uploaded.map((u) => u.url));
      oldImagesToDelete = Array.isArray(existing.image_urls) ? existing.image_urls : [];
    } else if (Array.isArray(updateData.image_urls)) {
      payload.image_urls = JSON.stringify(updateData.image_urls);
    }

    const updated = await PromoRepository.update(id, payload);

    for (const oldUrl of oldImagesToDelete) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id);

    void RagService.dispatchKnowledgeWebhook({
      event: updated.is_active === false ? 'knowledge.deleted' : 'knowledge.updated',
      source: 'promos',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return updated;
  }

  /**
   * Replace promo image list via Cloudinary
   */
  static async updatePromoImages(id, fileOrBuffers) {
    const existing = await PromoRepository.findById(id);
    if (!existing) {
      throw new AppError('Promo not found', HttpStatus.NOT_FOUND);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const oldImages = Array.isArray(existing.image_urls) ? existing.image_urls : [];

    const uploaded = await Promise.all(
      buffers.map((buf) =>
        uploadImageBuffer(buf, {
          folder: 'cat-cafe/promos',
          transformation: [{ width: 1600, height: 900, crop: 'limit' }, { quality: 'auto' }],
        })
      )
    );
    const newUrls = uploaded.map((u) => u.url);

    const updated = await PromoRepository.update(id, {
      image_urls: JSON.stringify(newUrls),
    });

    for (const oldUrl of oldImages) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id);

    void RagService.dispatchKnowledgeWebhook({
      event: updated.is_active === false ? 'knowledge.deleted' : 'knowledge.updated',
      source: 'promos',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return updated;
  }

  /**
   * Delete promo and clean up Cloudinary images
   */
  static async deletePromo(id) {
    const existing = await PromoRepository.findById(id);
    if (!existing) {
      throw new AppError('Promo not found', HttpStatus.NOT_FOUND);
    }

    await PromoRepository.delete(id);

    const oldImages = Array.isArray(existing.image_urls) ? existing.image_urls : [];
    for (const oldUrl of oldImages) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id);

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.deleted',
      source: 'promos',
      knowledgeId: id,
    });

    return true;
  }

  /**
   * Bulk import promos from Excel (.xlsx/.xls) or CSV (.csv) buffer
   * Supported columns: title, description, start_date, end_date, is_active, image_urls
   */
  static async importPromosFromSpreadsheet(fileBuffer) {
    const rows = parseSpreadsheetBuffer(fileBuffer);
    const validPayloads = [];
    const rowErrors = [];

    rows.forEach((row, idx) => {
      const rowNumber = idx + 2;
      const rawDesc = row.description ?? row.deskripsi;
      const candidate = {
        title: String(row.title ?? row.judul ?? '').trim(),
        description:
          rawDesc !== undefined && rawDesc !== null && String(rawDesc).trim() !== ''
            ? String(rawDesc).trim()
            : null,
        start_date: parseDateCell(row.start_date ?? row.tanggal_mulai),
        end_date: parseDateCell(row.end_date ?? row.tanggal_berakhir),
        is_active: parseBooleanCell(row.is_active ?? row.aktif, true),
        image_urls: parseUrlListCell(row.image_urls ?? row.image_url ?? row.foto_url),
      };

      const parsed = createPromoSchema.safeParse(candidate);
      if (!parsed.success) {
        rowErrors.push({
          row: rowNumber,
          errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
      } else {
        validPayloads.push({
          ...parsed.data,
          image_urls: JSON.stringify(parsed.data.image_urls || []),
        });
      }
    });

    if (rowErrors.length > 0) {
      throw new AppError(
        `Spreadsheet validation failed on ${rowErrors.length} row(s)`,
        HttpStatus.UNPROCESSABLE_ENTITY,
        rowErrors
      );
    }

    const inserted = await PromoRepository.bulkCreate(validPayloads);

    if (inserted.length > 0) {
      // shortcut: single trigger for bulk import to avoid flooding /events
      void RagService.dispatchKnowledgeWebhook({
        event: 'knowledge.created',
        source: 'promos',
        knowledgeId: inserted[0].id,
        updatedAt: inserted[0].updated_at,
      });
    }

    return {
      imported_count: inserted.length,
      promos: inserted,
    };
  }

  static async invalidateCache(id) {
    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${id}`);
      }
    } catch (err) {
      logger.warn(`Redis del promo error: ${err.message}`);
    }
  }
}
