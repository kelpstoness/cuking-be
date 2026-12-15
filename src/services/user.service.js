import bcrypt from 'bcryptjs';
import { UserRepository } from '../repositories/user.repository.js';
import { redis } from '../config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../config/cloudinary.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { ErrorCode } from '../constants/errorCodes.js';
import { logger } from '../utils/logger.js';

const CACHE_KEY_PREFIX = 'user:profile:';
const CACHE_TTL = 300; // 5 minutes

export class UserService {
  /**
   * Get paginated users
   */
  static async getUsers(page = 1, limit = 10) {
    const offset = (page - 1) * limit;
    const { users, total } = await UserRepository.findAll({ limit, offset });

    return {
      users,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get user by ID with Redis Cache Aside pattern
   */
  static async getUserById(id) {
    const cacheKey = `${CACHE_KEY_PREFIX}${id}`;

    // Try Redis cache
    try {
      if (redis.status === 'ready') {
        const cached = await redis.get(cacheKey);
        if (cached) {
          logger.debug(`Cache hit for key: ${cacheKey}`);
          return JSON.parse(cached);
        }
      }
    } catch (err) {
      logger.warn(`Redis get error: ${err.message}`);
    }

    // Query Database
    const user = await UserRepository.findById(id);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    // Store in Redis
    try {
      if (redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(user), 'EX', CACHE_TTL);
        logger.debug(`Cached user for key: ${cacheKey}`);
      }
    } catch (err) {
      logger.warn(`Redis set error: ${err.message}`);
    }

    return user;
  }

  /**
   * Create a new user (admin function)
   */
  static async createUser(userData) {
    const existing = await UserRepository.findByEmail(userData.email);
    if (existing) {
      throw new AppError('Email already registered', HttpStatus.CONFLICT, null, ErrorCode.EMAIL_TAKEN);
    }

    const { password, ...rest } = userData;
    const password_hash = password ? await bcrypt.hash(password, 10) : undefined;

    return UserRepository.create({
      ...rest,
      password_hash,
      is_email_verified: true,
      is_simulated: false,
    });
  }

  /**
   * Update existing user and invalidate cache
   */
  static async updateUser(id, updateData) {
    const user = await UserRepository.findById(id);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    if (updateData.email && updateData.email !== user.email) {
      const emailExists = await UserRepository.findByEmail(updateData.email);
      if (emailExists) {
        throw new AppError('Email already in use', HttpStatus.CONFLICT, null, ErrorCode.EMAIL_TAKEN);
      }
    }

    const updated = await UserRepository.update(id, updateData);

    // Invalidate Redis cache
    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${id}`);
      }
    } catch (err) {
      logger.warn(`Redis del error: ${err.message}`);
    }

    return updated;
  }

  /**
   * Update authenticated user's own profile and invalidate cache
   * @param {string} userId
   * @param {object} profileData
   */
  static async updateProfile(userId, profileData) {
    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    const updated = await UserRepository.update(userId, profileData);

    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${userId}`);
      }
    } catch (err) {
      logger.warn(`Redis del error: ${err.message}`);
    }

    return updated;
  }

  /**
   * Upload and update user avatar via Cloudinary
   * Automatically deletes previous Cloudinary avatar and invalidates Redis cache
   * @param {string} userId
   * @param {Buffer} fileBuffer
   */
  static async updateAvatar(userId, fileBuffer) {
    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    const oldAvatarUrl = user.avatar_url;

    const { url } = await uploadImageBuffer(fileBuffer, {
      folder: 'cat-cafe/avatars',
      transformation: [
        { width: 500, height: 500, crop: 'fill', gravity: 'face' },
        { quality: 'auto' },
      ],
    });

    const updated = await UserRepository.update(userId, { avatar_url: url });

    if (oldAvatarUrl) {
      await deleteImageByUrl(oldAvatarUrl);
    }

    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${userId}`);
      }
    } catch (err) {
      logger.warn(`Redis del error: ${err.message}`);
    }

    return updated;
  }

  /**
   * Delete user and invalidate cache
   */
  static async deleteUser(id) {
    const user = await UserRepository.findById(id);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    await UserRepository.delete(id);

    // Invalidate Redis cache
    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${id}`);
      }
    } catch (err) {
      logger.warn(`Redis del error: ${err.message}`);
    }

    return true;
  }
}
