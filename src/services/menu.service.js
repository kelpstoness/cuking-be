import { MenuRepository } from '../repositories/menu.repository.js';
import { redis } from '../config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../config/cloudinary.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';

const CACHE_KEY_PREFIX = 'menu:detail:';
const CACHE_TTL = 300; // 5 minutes

const normalizeBuffers = (fileOrBuffers) => {
  if (!fileOrBuffers) return [];
  if (Buffer.isBuffer(fileOrBuffers)) return [fileOrBuffers];
  if (Array.isArray(fileOrBuffers)) return fileOrBuffers.filter((b) => Buffer.isBuffer(b));
  return [];
};

export class MenuService {
  /**
   * Get paginated menus with optional category, is_available & search filters
   */
  static async getMenus({ page = 1, limit = 10, category, isAvailable, search } = {}) {
    const offset = (page - 1) * limit;
    const { menus, total } = await MenuRepository.findAll({
      limit,
      offset,
      category,
      isAvailable,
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

    return MenuRepository.create({
      ...menuData,
      image_urls: JSON.stringify(imageUrls),
    });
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

    return true;
  }

  static async invalidateCache(id) {
    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${id}`);
      }
    } catch (err) {
      logger.warn(`Redis del menu error: ${err.message}`);
    }
  }
}
