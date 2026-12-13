import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { UserRepository } from '../repositories/user.repository.js';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { REFRESH_TOKEN_TTL_SECONDS } from '../utils/cookie.js';
import { enqueueOtpEmail } from '../queues/notification.queue.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';

const USER_CACHE_PREFIX = 'user:profile:';
const TOKEN_BLACKLIST_PREFIX = 'token:blacklist:';
const REFRESH_TOKEN_PREFIX = 'rt:';
const OTP_VERIFY_PREFIX = 'otp:verify:';
const OTP_RESET_PREFIX = 'otp:reset:';
const OTP_COOLDOWN_PREFIX = 'otp:cooldown:';
const OTP_ATTEMPTS_PREFIX = 'otp:attempts:';
const OTP_MAX_ATTEMPTS = 5;
const USER_CACHE_TTL = 300; // 5 minutes
const OTP_TTL_SECONDS = 10 * 60; // 10 minutes
const OTP_COOLDOWN_SECONDS = 60; // 1 minute cooldown between OTP sends

export const googleClient = new OAuth2Client(env.GOOGLE.CLIENT_ID);

export class AuthService {
  /**
   * Generate short-lived Access JWT Token
   * @param {object} payload
   */
  static generateToken(payload) {
    return jwt.sign(payload, env.JWT.SECRET, {
      expiresIn: env.JWT.EXPIRES_IN,
    });
  }

  /**
   * Generate long-lived Refresh JWT Token and store its JTI in Redis
   * @param {string} userId
   */
  static async generateRefreshToken(userId) {
    const jti = crypto.randomUUID();
    const refreshToken = jwt.sign({ id: userId, jti }, env.JWT.REFRESH_SECRET, {
      expiresIn: env.JWT.REFRESH_EXPIRES_IN,
    });

    const redisKey = `${REFRESH_TOKEN_PREFIX}${userId}:${jti}`;
    try {
      if (redis.status === 'ready') {
        await redis.set(redisKey, 'valid', 'EX', REFRESH_TOKEN_TTL_SECONDS);
      }
    } catch (err) {
      logger.warn(`Redis set refresh token error: ${err.message}`);
    }

    return refreshToken;
  }

  /**
   * Revoke a single refresh token in Redis
   * @param {string} userId
   * @param {string} jti
   */
  static async revokeRefreshToken(userId, jti) {
    try {
      if (redis.status === 'ready') {
        await redis.del(`${REFRESH_TOKEN_PREFIX}${userId}:${jti}`);
      }
    } catch (err) {
      logger.warn(`Redis del refresh token error: ${err.message}`);
    }
  }

  /**
   * Revoke ALL refresh tokens for a user (used on reuse detection & password change)
   * Uses non-blocking Redis SCAN
   * @param {string} userId
   */
  static async revokeAllUserRefreshTokens(userId) {
    try {
      if (redis.status !== 'ready' || typeof redis.scan !== 'function') {
        return;
      }

      const pattern = `${REFRESH_TOKEN_PREFIX}${userId}:*`;
      let cursor = '0';
      do {
        const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          await redis.del(...keys);
        }
      } while (cursor !== '0');
    } catch (err) {
      logger.warn(`Redis revoke all refresh tokens error: ${err.message}`);
    }
  }

  /**
   * Generate cryptographically secure 6-digit OTP
   */
  static generateOtp() {
    return crypto.randomInt(100000, 1000000).toString();
  }

  /**
   * Enforce 60-second per-email OTP send cooldown via Redis
   * @param {'verify' | 'reset'} type
   * @param {string} email
   */
  static async enforceOtpCooldown(type, email) {
    if (redis.status !== 'ready') return;

    const cooldownKey = `${OTP_COOLDOWN_PREFIX}${type}:${email}`;
    const ttl = typeof redis.ttl === 'function' ? await redis.ttl(cooldownKey) : -2;

    if (ttl > 0) {
      throw new AppError(
        `Please wait ${ttl} seconds before requesting a new OTP.`,
        HttpStatus.TOO_MANY_REQUESTS,
        { retry_after_seconds: ttl }
      );
    }
  }

  /**
   * Start 60-second per-email OTP cooldown in Redis
   * @param {'verify' | 'reset'} type
   * @param {string} email
   */
  static async setOtpCooldown(type, email) {
    if (redis.status !== 'ready') return;

    const cooldownKey = `${OTP_COOLDOWN_PREFIX}${type}:${email}`;
    await redis.set(cooldownKey, '1', 'EX', OTP_COOLDOWN_SECONDS);
  }

  /**
   * Register a new user
   * Admin accounts are auto-verified; regular users receive a 6-digit email verification OTP
   * @param {object} userData
   */
  static async register(userData) {
    const existing = await UserRepository.findByEmail(userData.email);
    if (existing) {
      throw new AppError('Email is already registered', HttpStatus.CONFLICT);
    }

    const { password, ...rest } = userData;
    const password_hash = await bcrypt.hash(password, 10);
    const isEmailVerified = rest.role === 'admin';

    const user = await UserRepository.create({
      ...rest,
      password_hash,
      is_email_verified: isEmailVerified,
      is_simulated: false,
    });

    if (!isEmailVerified) {
      const otp = this.generateOtp();
      if (redis.status === 'ready') {
        await redis.set(`${OTP_VERIFY_PREFIX}${user.email}`, otp, 'EX', OTP_TTL_SECONDS);
        await redis.del(`${OTP_ATTEMPTS_PREFIX}verify:${user.email}`);
        await this.setOtpCooldown('verify', user.email);
      }
      await enqueueOtpEmail({
        to: user.email,
        fullName: user.full_name,
        otp,
        purpose: 'verify_email',
      });
    }

    return { user, requires_verification: !isEmailVerified };
  }

  /**
   * Login user (requires verified email)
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

    if (!user.is_email_verified) {
      throw new AppError(
        'Email is not verified yet. Please verify your email using the OTP sent to your inbox before logging in.',
        HttpStatus.FORBIDDEN
      );
    }

    // eslint-disable-next-line no-unused-vars
    const { password_hash, ...safeUser } = user;

    const token = this.generateToken({
      id: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
    });
    const refreshToken = await this.generateRefreshToken(safeUser.id);

    return { user: safeUser, token, refreshToken };
  }

  /**
   * Login or Register via Google OAuth
   * Strictly creates new accounts with role: 'user'
   * @param {string} idToken
   */
  static async loginWithGoogle(idToken) {
    if (env.NODE_ENV === 'production' && !env.GOOGLE.CLIENT_ID) {
      throw new AppError('Google OAuth is not configured', HttpStatus.INTERNAL_SERVER_ERROR);
    }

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
      throw new AppError(
        'Google token does not contain a valid email address',
        HttpStatus.BAD_REQUEST
      );
    }

    if (payload.email_verified === false) {
      throw new AppError('Google account email is not verified', HttpStatus.UNAUTHORIZED);
    }

    const { email, name, picture } = payload;
    let user = await UserRepository.findByEmail(email);
    let isNewUser = false;

    if (!user) {
      // Auto-register user with role: 'user' and email automatically verified by Google
      user = await UserRepository.create({
        full_name: name || email.split('@')[0],
        email,
        password_hash: null,
        avatar_url: picture || null,
        role: 'user', // Enforce role user for Google OAuth
        is_email_verified: true,
        is_simulated: false,
      });
      isNewUser = true;
    } else {
      const updates = {};
      if (!user.avatar_url && picture) updates.avatar_url = picture;
      if (!user.is_email_verified) updates.is_email_verified = true;

      if (Object.keys(updates).length > 0) {
        user = await UserRepository.update(user.id, updates);
        if (redis.status === 'ready') {
          await redis.del(`${USER_CACHE_PREFIX}${user.id}`);
        }
      }
    }

    const token = this.generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });
    const refreshToken = await this.generateRefreshToken(user.id);

    return { user, token, refreshToken, is_new_user: isNewUser };
  }

  /**
   * Rotate refresh token and issue a fresh access token + refresh token pair.
   * Implements Refresh Token Reuse Detection: if a cryptographically valid
   * refresh token is missing from Redis (already rotated/used), all sessions
   * for that user are immediately revoked.
   * @param {string} incomingRefreshToken
   */
  static async refreshAccessToken(incomingRefreshToken) {
    if (!incomingRefreshToken) {
      const missingErr = new AppError('Refresh token is missing', HttpStatus.UNAUTHORIZED);
      missingErr.skipSecurityLog = true;
      throw missingErr;
    }

    let decoded;
    try {
      decoded = jwt.verify(incomingRefreshToken, env.JWT.REFRESH_SECRET);
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        throw new AppError('Refresh token has expired. Please login again.', HttpStatus.UNAUTHORIZED);
      }
      throw new AppError('Invalid refresh token', HttpStatus.UNAUTHORIZED);
    }

    const { id: userId, jti } = decoded;
    if (!userId || !jti) {
      throw new AppError('Invalid refresh token payload', HttpStatus.UNAUTHORIZED);
    }

    // Check Redis store for rotation & reuse detection
    if (redis.status === 'ready') {
      const redisKey = `${REFRESH_TOKEN_PREFIX}${userId}:${jti}`;
      const stored = await redis.get(redisKey);

      if (!stored) {
        // Reuse detection: valid signature but already consumed -> revoke all sessions!
        logger.warn(`Refresh token reuse detected for user ${userId}. Revoking all sessions.`);
        await this.revokeAllUserRefreshTokens(userId);
        throw new AppError(
          'Refresh token reuse detected. All sessions have been revoked. Please login again.',
          HttpStatus.UNAUTHORIZED
        );
      }

      // Consume old refresh token (Rotation)
      await redis.del(redisKey);
    }

    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new AppError('User no longer exists', HttpStatus.UNAUTHORIZED);
    }

    const token = this.generateToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });
    const newRefreshToken = await this.generateRefreshToken(user.id);

    return { user, token, refreshToken: newRefreshToken };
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
   * Verify OTP with per-code 5-attempt cap; deletes OTP after 5 failed attempts
   * @param {'verify' | 'reset'} type
   * @param {string} email
   * @param {string} otp
   */
  static async verifyOtpCode(type, email, otp) {
    const otpPrefix = type === 'reset' ? OTP_RESET_PREFIX : OTP_VERIFY_PREFIX;
    const otpKey = `${otpPrefix}${email}`;
    const attemptsKey = `${OTP_ATTEMPTS_PREFIX}${type}:${email}`;
    const storedOtp = redis.status === 'ready' ? await redis.get(otpKey) : null;

    if (!storedOtp) {
      throw new AppError('Invalid or expired OTP code', HttpStatus.BAD_REQUEST);
    }

    if (storedOtp !== otp) {
      if (redis.status === 'ready') {
        const attempts = Number((await redis.get(attemptsKey)) || 0) + 1;
        if (attempts >= OTP_MAX_ATTEMPTS) {
          await redis.del(otpKey);
          await redis.del(attemptsKey);
          throw new AppError(
            'Too many failed OTP attempts. Please request a new OTP code.',
            HttpStatus.BAD_REQUEST
          );
        }
        await redis.set(attemptsKey, String(attempts), 'EX', OTP_TTL_SECONDS);
      }
      throw new AppError('Invalid or expired OTP code', HttpStatus.BAD_REQUEST);
    }

    if (redis.status === 'ready') {
      await redis.del(otpKey);
      await redis.del(attemptsKey);
    }
  }

  /**
   * Verify user's email using 6-digit OTP stored in Redis
   * @param {string} email
   * @param {string} otp
   */
  static async verifyEmail(email, otp) {
    const user = await UserRepository.findByEmail(email);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    if (user.is_email_verified) {
      throw new AppError('Email is already verified', HttpStatus.BAD_REQUEST);
    }

    await this.verifyOtpCode('verify', email, otp);

    const updatedUser = await UserRepository.update(user.id, { is_email_verified: true });

    if (redis.status === 'ready') {
      await redis.del(`${USER_CACHE_PREFIX}${user.id}`);
    }

    return updatedUser;
  }

  /**
   * Resend 6-digit email verification OTP (60-second per-email cooldown)
   * @param {string} email
   */
  static async resendVerificationOtp(email) {
    const user = await UserRepository.findByEmail(email);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    if (user.is_email_verified) {
      throw new AppError('Email is already verified', HttpStatus.BAD_REQUEST);
    }

    await this.enforceOtpCooldown('verify', email);

    const otp = this.generateOtp();
    if (redis.status === 'ready') {
      await redis.set(`${OTP_VERIFY_PREFIX}${email}`, otp, 'EX', OTP_TTL_SECONDS);
      await redis.del(`${OTP_ATTEMPTS_PREFIX}verify:${email}`);
      await this.setOtpCooldown('verify', email);
    }

    await enqueueOtpEmail({
      to: user.email,
      fullName: user.full_name,
      otp,
      purpose: 'verify_email',
    });

    return true;
  }

  /**
   * Request 6-digit OTP for forgot password (60-second per-email cooldown)
   * Requires verified email and non-Google-only account
   * @param {string} email
   */
  static async forgotPassword(email) {
    const user = await UserRepository.findByEmailWithPassword(email);

    // Prevent email enumeration: silently succeed if email does not exist
    if (!user) {
      return true;
    }

    if (!user.password_hash) {
      throw new AppError(
        'This account uses Google Sign-In and does not have a password to reset.',
        HttpStatus.BAD_REQUEST
      );
    }

    if (!user.is_email_verified) {
      throw new AppError(
        'Please verify your email address before resetting your password.',
        HttpStatus.FORBIDDEN
      );
    }

    await this.enforceOtpCooldown('reset', email);

    const otp = this.generateOtp();
    if (redis.status === 'ready') {
      await redis.set(`${OTP_RESET_PREFIX}${email}`, otp, 'EX', OTP_TTL_SECONDS);
      await redis.del(`${OTP_ATTEMPTS_PREFIX}reset:${email}`);
      await this.setOtpCooldown('reset', email);
    }

    await enqueueOtpEmail({
      to: user.email,
      fullName: user.full_name,
      otp,
      purpose: 'reset_password',
    });

    return true;
  }

  /**
   * Reset password using 6-digit OTP from Redis and revoke all active refresh sessions
   * @param {string} email
   * @param {string} otp
   * @param {string} newPassword
   */
  static async resetPassword(email, otp, newPassword) {
    const user = await UserRepository.findByEmailWithPassword(email);
    if (!user) {
      throw new AppError('Invalid or expired OTP code', HttpStatus.BAD_REQUEST);
    }

    await this.verifyOtpCode('reset', email, otp);

    const newPasswordHash = await bcrypt.hash(newPassword, 10);
    await UserRepository.updatePassword(user.id, newPasswordHash);

    await this.revokeAllUserRefreshTokens(user.id);

    return true;
  }

  /**
   * Change user password and revoke all active refresh sessions
   * Requires verified email
   * @param {string} userId
   * @param {string} oldPassword
   * @param {string} newPassword
   */
  static async changePassword(userId, oldPassword, newPassword) {
    const user = await UserRepository.findByIdWithPassword(userId);
    if (!user) {
      throw new AppError('User not found', HttpStatus.NOT_FOUND);
    }

    if (!user.is_email_verified) {
      throw new AppError(
        'Please verify your email address before changing your password.',
        HttpStatus.FORBIDDEN
      );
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
    await this.revokeAllUserRefreshTokens(userId);

    return true;
  }

  /**
   * Logout user: blacklist access token and revoke current refresh token in Redis
   * @param {string} accessToken
   * @param {string} [refreshToken]
   */
  static async logout(accessToken, refreshToken) {
    try {
      const decoded = jwt.decode(accessToken);
      if (decoded && decoded.exp) {
        const remainingSeconds = Math.max(1, decoded.exp - Math.floor(Date.now() / 1000));
        if (redis.status === 'ready') {
          await redis.set(
            `${TOKEN_BLACKLIST_PREFIX}${accessToken}`,
            'blacklisted',
            'EX',
            remainingSeconds
          );
        }
      }
    } catch (err) {
      logger.warn(`Redis blacklist token error: ${err.message}`);
    }

    if (refreshToken) {
      try {
        const decodedRefresh = jwt.verify(refreshToken, env.JWT.REFRESH_SECRET);
        if (decodedRefresh?.id && decodedRefresh?.jti) {
          await this.revokeRefreshToken(decodedRefresh.id, decodedRefresh.jti);
        }
      } catch {
        // Ignore expired/invalid refresh token on logout
      }
    }

    return true;
  }

  /**
   * Check if access token is blacklisted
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
