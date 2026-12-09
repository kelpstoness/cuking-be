import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '../config/redis.js';
import { env } from '../config/env.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logSecurityEvent } from '../utils/securityLogger.js';

/**
 * Factory to create rate limiter middlewares backed by Redis
 * @param {object} options
 * @param {number} [options.windowMs=900000] - 15 minutes in ms
 * @param {number} [options.max=100] - Limit each IP to X requests per windowMs
 * @param {string} [options.message] - Custom error message
 * @param {string} [options.prefix='rl:'] - Redis key prefix
 */
export const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 100,
  message = 'Too many requests from this IP, please try again later.',
  prefix = 'rl:gen:',
} = {}) => {
  const store =
    env.NODE_ENV === 'test'
      ? undefined
      : new RedisStore({
          // @ts-expect-error - ioredis sendCommand binding
          sendCommand: (...args) => redis.call(...args),
          prefix,
        });

  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    passOnStoreError: true, // If Redis is down, don't block user requests
    store,
    handler: async (req, res) => {
      await logSecurityEvent({
        event: 'RATE_LIMIT_EXCEEDED',
        req,
        status: HttpStatus.TOO_MANY_REQUESTS,
        message,
        meta: { limiter: prefix },
      });
      return ApiResponse.error(res, message, HttpStatus.TOO_MANY_REQUESTS);
    },
  });
};

/**
 * Global rate limiter (applied to all /api/v1 routes)
 * Configurable via RATE_LIMIT_GLOBAL_WINDOW_MINUTES & RATE_LIMIT_GLOBAL_MAX in .env
 */
export const globalLimiter = createRateLimiter({
  windowMs: env.RATE_LIMIT.GLOBAL_WINDOW_MINUTES * 60 * 1000,
  max: env.RATE_LIMIT.GLOBAL_MAX,
  message: `Too many requests, please try again after ${env.RATE_LIMIT.GLOBAL_WINDOW_MINUTES} minutes.`,
  prefix: 'rl:global:',
});

/**
 * Stricter rate limiter for authentication routes (login / register / OTP / forgot-password)
 * Configurable via RATE_LIMIT_AUTH_WINDOW_MINUTES & RATE_LIMIT_AUTH_MAX in .env
 */
export const authLimiter = createRateLimiter({
  windowMs: env.RATE_LIMIT.AUTH_WINDOW_MINUTES * 60 * 1000,
  max: env.RATE_LIMIT.AUTH_MAX,
  message: `Too many authentication attempts. Please try again after ${env.RATE_LIMIT.AUTH_WINDOW_MINUTES} minutes.`,
  prefix: 'rl:auth:',
});

