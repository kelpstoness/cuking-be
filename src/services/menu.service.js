import { MenuRepository } from '../repositories/menu.repository.js';
import { createMenuSchema } from '../validations/menu.validation.js';
import {
  parseSpreadsheetBuffer,
  parseUrlListCell,
  parseBooleanCell,
} from '../utils/spreadsheet.js';
import { redis } from '../config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../config/cloudinary.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';
import { RagService } from './rag.service.js';
import { SiteSettingService } from './siteSetting.service.js';

const CACHE_KEY_PREFIX = 'menu:detail:';
const CACHE_TTL = 300; // 5 minutes

const normalizeBuffers = (fileOrBuffers) => {
  if (!fileOrBuffers) return [];
  if (Buffer.isBuffer(fileOrBuffers)) return [fileOrBuffers];
  if (Array.isArray(fileOrBuffers)) return fileOrBuffers.filter((b) => Buffer.isBuffer(b));
  return [];
};

const parseVariantsCell = (raw) => {
  if (raw === undefined || raw === null) return [];
  const trimmed = String(raw).trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) return trimmed;

  const parts = trimmed
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter(Boolean);
  const parsed = [];
  for (const part of parts) {
    const colonIdx = part.indexOf(':');
    if (colonIdx <= 0) return trimmed;
    const label = part.slice(0, colonIdx).trim();
    const priceRaw = part.slice(colonIdx + 1).trim();
    if (!label || !priceRaw) return trimmed;
    parsed.push({ label, price: Number(priceRaw) });
  }
  return parsed;
};

export class MenuService {
  /**
   * Get paginated menus with optional category, is_available, is_best_seller & search filters
   */
  static async getMenus({ page = 1, limit = 10, category, isAvailable, isBestSeller, search } = {}) {
    const offset = (page - 1) * limit;
    const { menus, total } = await MenuRepository.findAll({
      limit,
      offset,
      category,
      isAvailable,
      isBestSeller,
      search,
    });

    return {
      menus,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get menu by ID (with Redis Cache-Aside)
   */
  static async getMenuById(id) {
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
      logger.warn(`Redis get menu error: ${err.message}`);
    }

    const menu = await MenuRepository.findById(id);
    if (!menu) {
      throw new AppError('Menu not found', HttpStatus.NOT_FOUND);
    }

    try {
      if (redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(menu), 'EX', CACHE_TTL);
      }
    } catch (err) {
      logger.warn(`Redis set menu error: ${err.message}`);
    }

    return menu;
  }

  /**
   * Create a new menu (supports single or multiple image uploads)
   */
  static async createMenu(menuData, fileOrBuffers) {
    const buffers = normalizeBuffers(fileOrBuffers);
    let imageUrls = Array.isArray(menuData.image_urls) ? [...menuData.image_urls] : [];

    if (buffers.length > 0) {
      const uploaded = await Promise.all(
        buffers.map((buf) =>
          uploadImageBuffer(buf, {
            folder: 'cat-cafe/menus',
            transformation: [{ width: 1000, height: 1000, crop: 'limit' }, { quality: 'auto' }],
          })
        )
      );
      imageUrls = uploaded.map((u) => u.url);
    }

    const variants = Array.isArray(menuData.variants) ? menuData.variants : [];
    const price =
      menuData.price !== undefined
        ? menuData.price
        : Math.min(...variants.map((v) => v.price));

    const created = await MenuRepository.create({
      ...menuData,
      price,
      variants: JSON.stringify(variants),
      image_urls: JSON.stringify(imageUrls),
    });

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.created',
      source: 'menus',
      knowledgeId: created.id,
      updatedAt: created.updated_at,
    });

    return created;
  }

  /**
   * Update menu by ID
   */
  static async updateMenu(id, updateData, fileOrBuffers) {
    const existing = await MenuRepository.findById(id);
    if (!existing) {
      throw new AppError('Menu not found', HttpStatus.NOT_FOUND);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const payload = { ...updateData };
    let oldImagesToDelete = [];

    if (Array.isArray(updateData.variants)) {
      payload.variants = JSON.stringify(updateData.variants);
      if (updateData.price === undefined && updateData.variants.length > 0) {
        payload.price = Math.min(...updateData.variants.map((v) => v.price));
      }
    }

    if (buffers.length > 0) {
      const uploaded = await Promise.all(
        buffers.map((buf) =>
          uploadImageBuffer(buf, {
            folder: 'cat-cafe/menus',
            transformation: [{ width: 1000, height: 1000, crop: 'limit' }, { quality: 'auto' }],
          })
        )
      );
      payload.image_urls = JSON.stringify(uploaded.map((u) => u.url));
      oldImagesToDelete = Array.isArray(existing.image_urls) ? existing.image_urls : [];
    } else if (Array.isArray(updateData.image_urls)) {
      payload.image_urls = JSON.stringify(updateData.image_urls);
    }

    const updated = await MenuRepository.update(id, payload);

    for (const oldUrl of oldImagesToDelete) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id);

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'menus',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return updated;
  }

  /**
   * Replace menu image list via Cloudinary
   */
  static async updateMenuImages(id, fileOrBuffers) {
    const existing = await MenuRepository.findById(id);
    if (!existing) {
      throw new AppError('Menu not found', HttpStatus.NOT_FOUND);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const oldImages = Array.isArray(existing.image_urls) ? existing.image_urls : [];

    const uploaded = await Promise.all(
      buffers.map((buf) =>
        uploadImageBuffer(buf, {
          folder: 'cat-cafe/menus',
          transformation: [{ width: 1000, height: 1000, crop: 'limit' }, { quality: 'auto' }],
        })
      )
    );
    const newUrls = uploaded.map((u) => u.url);

    const updated = await MenuRepository.update(id, {
      image_urls: JSON.stringify(newUrls),
    });

    for (const oldUrl of oldImages) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id);

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'menus',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return updated;
  }

  /**
   * Toggle or explicitly set best seller status on a menu item
   */
  static async toggleBestSeller(id, isBestSeller) {
    const existing = await MenuRepository.findById(id);
    if (!existing) {
      throw new AppError('Menu not found', HttpStatus.NOT_FOUND);
    }

    const nextValue =
      typeof isBestSeller === 'boolean' ? isBestSeller : !existing.is_best_seller;
    const updated = await MenuRepository.update(id, { is_best_seller: nextValue });

    await this.invalidateCache(id);

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'menus',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return updated;
  }

  /**
   * Delete menu and remove all associated Cloudinary images
   */
  static async deleteMenu(id) {
    const existing = await MenuRepository.findById(id);
    if (!existing) {
      throw new AppError('Menu not found', HttpStatus.NOT_FOUND);
    }

    await MenuRepository.delete(id);

    const oldImages = Array.isArray(existing.image_urls) ? existing.image_urls : [];
    for (const oldUrl of oldImages) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id);

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.deleted',
      source: 'menus',
      knowledgeId: id,
    });

    return true;
  }

  /**
   * Bulk import menus from Excel (.xlsx/.xls) or CSV (.csv) buffer
   * Supported columns: name, category, description, price, is_available, image_urls
   */
  static async importMenusFromSpreadsheet(fileBuffer) {
    const rows = parseSpreadsheetBuffer(fileBuffer);
    const validPayloads = [];
    const rowErrors = [];

    rows.forEach((row, idx) => {
      const rowNumber = idx + 2; // Row 1 is header
      const rawDesc = row.description ?? row.deskripsi;
      const candidate = {
        name: String(row.name ?? row.nama ?? '').trim(),
        category: String(row.category ?? row.kategori ?? '').trim(),
        description:
          rawDesc !== undefined && rawDesc !== null && String(rawDesc).trim() !== ''
            ? String(rawDesc).trim()
            : null,
        price: row.price ?? row.harga,
        variants: parseVariantsCell(row.variants ?? row.varian),
        is_available: parseBooleanCell(row.is_available ?? row.tersedia, true),
        is_best_seller: parseBooleanCell(row.is_best_seller ?? row.best_seller, false),
        image_urls: parseUrlListCell(row.image_urls ?? row.image_url ?? row.foto_url),
      };

      const parsed = createMenuSchema.safeParse(candidate);
      if (!parsed.success) {
        rowErrors.push({
          row: rowNumber,
          errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
      } else {
        const variants = parsed.data.variants || [];
        const price =
          parsed.data.price !== undefined
            ? parsed.data.price
            : Math.min(...variants.map((v) => v.price));
        validPayloads.push({
          ...parsed.data,
          price,
          variants: JSON.stringify(variants),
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

    const inserted = await MenuRepository.bulkCreate(validPayloads);

    if (inserted.length > 0) {
      // shortcut: single trigger for bulk import to avoid flooding /events
      void RagService.dispatchKnowledgeWebhook({
        event: 'knowledge.created',
        source: 'menus',
        knowledgeId: inserted[0].id,
        updatedAt: inserted[0].updated_at,
      });
    }

    return {
      imported_count: inserted.length,
      menus: inserted,
    };
  }

  static async invalidateCache(id) {
    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${id}`);
      }
    } catch (err) {
      logger.warn(`Redis del menu error: ${err.message}`);
    }
    await SiteSettingService.invalidateCache();
  }
}
