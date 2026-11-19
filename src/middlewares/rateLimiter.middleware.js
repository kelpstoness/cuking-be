import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '../config/redis.js';
import { env } from '../config/env.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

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
    handler: (req, res) => {
      return ApiResponse.error(res, message, HttpStatus.TOO_MANY_REQUESTS);
    },
  });
};

/**
 * Global rate limiter (applied to all /api/v1 routes)
 * 100 requests per 15 minutes
 */
export const globalLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests, please try again after 15 minutes.',
  prefix: 'rl:global:',
});

/**
 * Stricter rate limiter for authentication routes (login / register / forgot-password)
 * 10 requests per 15 minutes to prevent brute-force attacks
 */
export const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many authentication attempts. Please try again after 15 minutes.',
  prefix: 'rl:auth:',
});

