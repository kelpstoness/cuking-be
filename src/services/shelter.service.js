import { ShelterRepository } from '../repositories/shelter.repository.js';
import { redis } from '../config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../config/cloudinary.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';

const CACHE_KEY_PREFIX = 'shelter:detail:';
const CACHE_TTL = 300; // 5 minutes

export class ShelterService {
  /**
   * Get paginated shelters with optional is_active & search filters
   * @param {object} params
   * @param {number} [params.page=1]
   * @param {number} [params.limit=10]
   * @param {boolean} [params.isActive]
   * @param {string} [params.search]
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
   * @param {string} id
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
   * Create a new shelter (with optional photo buffer upload to Cloudinary)
   * @param {object} shelterData
   * @param {Buffer} [fileBuffer]
   */
  static async createShelter(shelterData, fileBuffer) {
    let photoUrl = shelterData.photo_url || null;

    if (fileBuffer) {
      const uploaded = await uploadImageBuffer(fileBuffer, {
        folder: 'cat-cafe/shelters',
        transformation: [{ width: 1200, height: 800, crop: 'limit' }, { quality: 'auto' }],
      });
      photoUrl = uploaded.url;
    }

    return ShelterRepository.create({
      ...shelterData,
      photo_url: photoUrl,
    });
  }

  /**
   * Update existing shelter (with optional photo upload & cache invalidation)
   * @param {string} id
   * @param {object} updateData
   * @param {Buffer} [fileBuffer]
   */
  static async updateShelter(id, updateData, fileBuffer) {
    const existing = await ShelterRepository.findById(id);
    if (!existing) {
      throw new AppError('Shelter not found', HttpStatus.NOT_FOUND);
    }

    const payload = { ...updateData };
    let oldPhotoToDelete = null;

    if (fileBuffer) {
      const uploaded = await uploadImageBuffer(fileBuffer, {
        folder: 'cat-cafe/shelters',
        transformation: [{ width: 1200, height: 800, crop: 'limit' }, { quality: 'auto' }],
      });
      payload.photo_url = uploaded.url;
      oldPhotoToDelete = existing.photo_url;
    }

    const updated = await ShelterRepository.update(id, payload);

    if (oldPhotoToDelete) {
      await deleteImageByUrl(oldPhotoToDelete);
    }

    await this.invalidateCache(id);

    return updated;
  }

  /**
   * Upload and update shelter photo via Cloudinary
   * @param {string} id
   * @param {Buffer} fileBuffer
   */
  static async updateShelterPhoto(id, fileBuffer) {
    const existing = await ShelterRepository.findById(id);
    if (!existing) {
      throw new AppError('Shelter not found', HttpStatus.NOT_FOUND);
    }

    const oldPhotoUrl = existing.photo_url;

    const { url } = await uploadImageBuffer(fileBuffer, {
      folder: 'cat-cafe/shelters',
      transformation: [{ width: 1200, height: 800, crop: 'limit' }, { quality: 'auto' }],
    });

    const updated = await ShelterRepository.update(id, { photo_url: url });

    if (oldPhotoUrl) {
      await deleteImageByUrl(oldPhotoUrl);
    }

    await this.invalidateCache(id);

    return updated;
  }

  /**
   * Delete shelter, clean up Cloudinary image, and invalidate cache
   * @param {string} id
   */
  static async deleteShelter(id) {
    const existing = await ShelterRepository.findById(id);
    if (!existing) {
      throw new AppError('Shelter not found', HttpStatus.NOT_FOUND);
    }

    await ShelterRepository.delete(id);

    if (existing.photo_url) {
      await deleteImageByUrl(existing.photo_url);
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
