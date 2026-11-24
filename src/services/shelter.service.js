import { ShelterRepository } from '../repositories/shelter.repository.js';
import { redis } from '../config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../config/cloudinary.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';

const CACHE_KEY_PREFIX = 'shelter:detail:';
const CACHE_TTL = 300; // 5 minutes

const normalizeBuffers = (fileOrBuffers) => {
  if (!fileOrBuffers) return [];
  if (Buffer.isBuffer(fileOrBuffers)) return [fileOrBuffers];
  if (Array.isArray(fileOrBuffers)) return fileOrBuffers.filter((b) => Buffer.isBuffer(b));
  return [];
};

export class ShelterService {
  /**
   * Get paginated shelters with optional is_active & search filters
   */
  static async getShelters({ page = 1, limit = 10, isActive, search } = {}) {
    const offset = (page - 1) * limit;
    const { shelters, total } = await ShelterRepository.findAll({
      limit,
      offset,
      isActive,
      search,
    });

    return {
      shelters,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get shelter by ID (with Redis Cache-Aside)
   */
  static async getShelterById(id) {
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
      logger.warn(`Redis get shelter error: ${err.message}`);
    }

    const shelter = await ShelterRepository.findById(id);
    if (!shelter) {
      throw new AppError('Shelter not found', HttpStatus.NOT_FOUND);
    }

    try {
      if (redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(shelter), 'EX', CACHE_TTL);
      }
    } catch (err) {
      logger.warn(`Redis set shelter error: ${err.message}`);
    }

    return shelter;
  }

  /**
   * Create a new shelter (supports single buffer or array of buffers for photo_urls list)
   * @param {object} shelterData
   * @param {Buffer|Buffer[]} [fileOrBuffers]
   */
  static async createShelter(shelterData, fileOrBuffers) {
    const buffers = normalizeBuffers(fileOrBuffers);
    let photoUrls = Array.isArray(shelterData.photo_urls)
      ? [...shelterData.photo_urls]
      : shelterData.photo_url
        ? [shelterData.photo_url]
        : [];

    if (buffers.length > 0) {
      const uploadedList = await Promise.all(
        buffers.map((buf) =>
          uploadImageBuffer(buf, {
            folder: 'cat-cafe/shelters',
            transformation: [{ width: 1200, height: 800, crop: 'limit' }, { quality: 'auto' }],
          })
        )
      );
      photoUrls = uploadedList.map((u) => u.url);
    }

    const primaryPhoto = photoUrls[0] || null;

    return ShelterRepository.create({
      ...shelterData,
      photo_url: primaryPhoto,
      photo_urls: JSON.stringify(photoUrls),
    });
  }

  /**
   * Update existing shelter (with optional photo list upload & cache invalidation)
   * @param {string} id
   * @param {object} updateData
   * @param {Buffer|Buffer[]} [fileOrBuffers]
   */
  static async updateShelter(id, updateData, fileOrBuffers) {
    const existing = await ShelterRepository.findById(id);
    if (!existing) {
      throw new AppError('Shelter not found', HttpStatus.NOT_FOUND);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const payload = { ...updateData };
    let oldPhotosToDelete = [];

    if (buffers.length > 0) {
      const uploadedList = await Promise.all(
        buffers.map((buf) =>
          uploadImageBuffer(buf, {
            folder: 'cat-cafe/shelters',
            transformation: [{ width: 1200, height: 800, crop: 'limit' }, { quality: 'auto' }],
          })
        )
      );
      const newUrls = uploadedList.map((u) => u.url);
      payload.photo_url = newUrls[0] || null;
      payload.photo_urls = JSON.stringify(newUrls);
      oldPhotosToDelete = Array.isArray(existing.photo_urls) && existing.photo_urls.length > 0
        ? existing.photo_urls
        : existing.photo_url
          ? [existing.photo_url]
          : [];
    } else if (Array.isArray(updateData.photo_urls)) {
      payload.photo_url = updateData.photo_urls[0] || null;
      payload.photo_urls = JSON.stringify(updateData.photo_urls);
    } else if (updateData.photo_url !== undefined) {
      const urls = updateData.photo_url ? [updateData.photo_url] : [];
      payload.photo_url = updateData.photo_url || null;
      payload.photo_urls = JSON.stringify(urls);
    }

    const updated = await ShelterRepository.update(id, payload);

    for (const oldUrl of oldPhotosToDelete) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id);

    return updated;
  }

  /**
   * Upload and update shelter photo(s) via Cloudinary
   * @param {string} id
   * @param {Buffer|Buffer[]} fileOrBuffers
   */
  static async updateShelterPhoto(id, fileOrBuffers) {
    const existing = await ShelterRepository.findById(id);
    if (!existing) {
      throw new AppError('Shelter not found', HttpStatus.NOT_FOUND);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const oldPhotos = Array.isArray(existing.photo_urls) && existing.photo_urls.length > 0
      ? existing.photo_urls
      : existing.photo_url
        ? [existing.photo_url]
        : [];

    const uploadedList = await Promise.all(
      buffers.map((buf) =>
        uploadImageBuffer(buf, {
          folder: 'cat-cafe/shelters',
          transformation: [{ width: 1200, height: 800, crop: 'limit' }, { quality: 'auto' }],
        })
      )
    );
    const newUrls = uploadedList.map((u) => u.url);

    const updated = await ShelterRepository.update(id, {
      photo_url: newUrls[0] || null,
      photo_urls: JSON.stringify(newUrls),
    });

    for (const oldUrl of oldPhotos) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache(id);

    return updated;
  }

  /**
   * Delete shelter, clean up all Cloudinary images in photo_urls, and invalidate cache
   * @param {string} id
   */
  static async deleteShelter(id) {
    const existing = await ShelterRepository.findById(id);
    if (!existing) {
      throw new AppError('Shelter not found', HttpStatus.NOT_FOUND);
    }

    await ShelterRepository.delete(id);

    const photosToDelete = Array.isArray(existing.photo_urls) && existing.photo_urls.length > 0
      ? existing.photo_urls
      : existing.photo_url
        ? [existing.photo_url]
        : [];

    for (const url of photosToDelete) {
      await deleteImageByUrl(url);
    }

    await this.invalidateCache(id);

    return true;
  }

  /**
   * Invalidate Redis cache for a shelter
   * @param {string} id
   */
  static async invalidateCache(id) {
    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${id}`);
      }
    } catch (err) {
      logger.warn(`Redis del shelter error: ${err.message}`);
    }
  }
}
