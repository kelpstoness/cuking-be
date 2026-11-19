import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { UserRepository } from '../repositories/user.repository.js';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';

const USER_CACHE_PREFIX = 'user:profile:';
const TOKEN_BLACKLIST_PREFIX = 'token:blacklist:';
const USER_CACHE_TTL = 300; // 5 minutes

export const googleClient = new OAuth2Client(env.GOOGLE.CLIENT_ID);

export class AuthService {
  /**
   * Generate JWT Token
   * @param {object} payload
   */
  static generateToken(payload) {
    return jwt.sign(payload, env.JWT.SECRET, {
      expiresIn: env.JWT.EXPIRES_IN,
    });
  }

  /**
   * Register a new user
   * @param {object} userData
   */
  static async register(userData) {
    const existing = await UserRepository.findByEmail(userData.email);
    if (existing) {
      throw new AppError('Email is already registered', HttpStatus.CONFLICT);
    }

    const { password, ...rest } = userData;
    const password_hash = await bcrypt.hash(password, 10);

    const user = await UserRepository.create({
      ...rest,
      password_hash,
      is_simulated: false,
    });

    const token = this.generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    return { user, token };
  }

  /**
   * Login user
   * @param {string} email
   * @param {string} password
   */
  static async login(email, password) {
    const user = await UserRepository.findByEmailWithPassword(email);
    if (!user) {
      throw new AppError('Invalid email or password', HttpStatus.UNAUTHORIZED);
    }

    if (!user.password_hash) {
      throw new AppError(
        'This account was registered using Google OAuth. Please log in with Google.',
        HttpStatus.BAD_REQUEST
      );
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      throw new AppError('Invalid email or password', HttpStatus.UNAUTHORIZED);
    }

    // eslint-disable-next-line no-unused-vars
    const { password_hash, ...safeUser } = user;

    const token = this.generateToken({
      id: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
    });

    return { user: safeUser, token };
  }

  /**
   * Login or Register via Google OAuth
   * Strictly creates new accounts with role: 'user'
   * @param {string} idToken
   */
  static async loginWithGoogle(idToken) {
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: env.GOOGLE.CLIENT_ID || undefined,
      });
      payload = ticket.getPayload();
    } catch (err) {
      logger.warn(`Google token verification failed: ${err.message}`);
      throw new AppError('Invalid or expired Google token', HttpStatus.UNAUTHORIZED);
    }

    if (!payload || !payload.email) {
      throw new AppError('Google token does not contain a valid email address', HttpStatus.BAD_REQUEST);
    }

    const { email, name, picture } = payload;
    let user = await UserRepository.findByEmail(email);
    let isNewUser = false;

    if (!user) {
      // Auto-register user with role: 'user'
      user = await UserRepository.create({
        full_name: name || email.split('@')[0],
        email,
        password_hash: null,
        avatar_url: picture || null,
        role: 'user', // Enforce role user for Google OAuth
        is_simulated: false,
      });
      isNewUser = true;
    } else {
      // If user exists and doesn't have an avatar, update avatar from Google
      if (!user.avatar_url && picture) {
        user = await UserRepository.update(user.id, { avatar_url: picture });
      }
    }

    const token = this.generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    return { user, token, is_new_user: isNewUser };
  }

  /**
   * Get authenticated user profile (with Redis caching)
   * @param {string} userId
   */
  static async getProfile(userId) {
    const cacheKey = `${USER_CACHE_PREFIX}${userId}`;

    try {
      if (redis.status === 'ready') {
        const cached = await redis.get(cacheKey);
        if (cached) {
          return JSON.parse(cached);
        }
      }
    } catch (err) {
      logger.warn(`Redis get profile error: ${err.message}`);
    }

    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    try {
      if (redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(user), 'EX', USER_CACHE_TTL);
      }
    } catch (err) {
      logger.warn(`Redis set profile error: ${err.message}`);
    }

    return user;
  }

  /**
   * Update profile
   * @param {string} userId
   * @param {object} profileData
   */
  static async updateProfile(userId, profileData) {
    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    const updated = await UserRepository.update(userId, profileData);

    // Invalidate Redis Cache
    try {
      if (redis.status === 'ready') {
        await redis.del(`${USER_CACHE_PREFIX}${userId}`);
      }
    } catch (err) {
      logger.warn(`Redis del profile error: ${err.message}`);
    }

    return updated;
  }

  /**
   * Change user password
   * @param {string} userId
   * @param {string} oldPassword
   * @param {string} newPassword
   */
  static async changePassword(userId, oldPassword, newPassword) {
    const user = await UserRepository.findByIdWithPassword(userId);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    if (!user.password_hash) {
      throw new AppError(
        'Cannot change password for an account registered via Google OAuth. Please set a password first.',
        HttpStatus.BAD_REQUEST
      );
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password_hash);
    if (!isMatch) {
      throw new AppError('Current password is incorrect', HttpStatus.BAD_REQUEST);
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 10);
    await UserRepository.updatePassword(userId, newPasswordHash);

    return true;
  }

  /**
   * Logout user and blacklist current token in Redis
   * @param {string} token
   */
  static async logout(token) {
    try {
      const decoded = jwt.decode(token);
      if (decoded && decoded.exp) {
        const remainingSeconds = Math.max(1, decoded.exp - Math.floor(Date.now() / 1000));
        if (redis.status === 'ready') {
          await redis.set(`${TOKEN_BLACKLIST_PREFIX}${token}`, 'blacklisted', 'EX', remainingSeconds);
        }
      }
    } catch (err) {
      logger.warn(`Redis blacklist token error: ${err.message}`);
    }

    return true;
  }

  /**
   * Check if token is blacklisted
   * @param {string} token
   */
  static async isTokenBlacklisted(token) {
    try {
      if (redis.status === 'ready') {
        const blacklisted = await redis.get(`${TOKEN_BLACKLIST_PREFIX}${token}`);
        return Boolean(blacklisted);
      }
    } catch (err) {
      logger.warn(`Redis check blacklist error: ${err.message}`);
    }
    return false;
  }
}
