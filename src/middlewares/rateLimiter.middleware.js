import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logSecurityEvent } from '../utils/securityLogger.js';

export const getNormalizedIp = (req) => ipKeyGenerator(req.ip || req.socket?.remoteAddress || 'unknown');

export const globalKeyGenerator = (req) => {
  const authHeader = req.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const decoded = jwt.verify(token, env.JWT.SECRET);
        if (decoded?.id) {
          return `user:${decoded.id}`;
        }
      } catch {
        // Invalid or forged tokens fall back to IP bucket
      }
    }
  }
  return `ip:${getNormalizedIp(req)}`;
};

export const authAccountKeyGenerator = (req) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const ip = getNormalizedIp(req);
  return email ? `${ip}:${email}` : ip;
};

/**
 * Factory to create rate limiter middlewares using in-memory store
 * @param {object} options
 * @param {number} [options.windowMs=900000] - 15 minutes in ms
 * @param {number} [options.max=300] - Limit per key per windowMs
 * @param {string} [options.message] - Custom error message
 * @param {string} [options.prefix='rl:'] - Limiter identifier prefix for logs
 * @param {Function} [options.keyGenerator] - Custom key generator
 * @param {boolean} [options.skipSuccessfulRequests=false] - Skip counting 2xx/3xx responses
 */
export const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 300,
  message = 'Too many requests, please try again later.',
  prefix = 'rl:gen:',
  keyGenerator = getNormalizedIp,
  skipSuccessfulRequests = false,
} = {}) => {
  // shortcut: in-memory store per process, upgrade to RedisStore if scaling to multiple backend replicas
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    keyGenerator,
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
 * Authenticated users are keyed by verified userId; guests share the normalized IP bucket.
 */
export const globalLimiter = createRateLimiter({
  windowMs: env.RATE_LIMIT.GLOBAL_WINDOW_MINUTES * 60 * 1000,
  max: env.RATE_LIMIT.GLOBAL_MAX,
  message: `Too many requests, please try again after ${env.RATE_LIMIT.GLOBAL_WINDOW_MINUTES} minutes.`,
  prefix: 'rl:global:',
  keyGenerator: globalKeyGenerator,
});

const authWindowMs = env.RATE_LIMIT.AUTH_WINDOW_MINUTES * 60 * 1000;
const authMax = env.RATE_LIMIT.AUTH_MAX;

/**
 * Auth rate limiter for login / register / google / verify-email / reset-password:
 * - Only counts failed attempts (skipSuccessfulRequests: true) so legitimate logins on shared Wi-Fi are unblocked
 * - Enforces per-(IP + email) limit plus a high per-IP ceiling against password spraying
 */
export const authLimiter = [
  createRateLimiter({
    windowMs: authWindowMs,
    max: authMax,
    message: `Too many authentication attempts. Please try again after ${env.RATE_LIMIT.AUTH_WINDOW_MINUTES} minutes.`,
    prefix: 'rl:auth:acct:',
    keyGenerator: authAccountKeyGenerator,
    skipSuccessfulRequests: true,
  }),
  createRateLimiter({
    windowMs: authWindowMs,
    max: Math.max(authMax * 5, 50),
    message: `Too many authentication attempts from this network. Please try again after ${env.RATE_LIMIT.AUTH_WINDOW_MINUTES} minutes.`,
    prefix: 'rl:auth:ip:',
    keyGenerator: getNormalizedIp,
    skipSuccessfulRequests: true,
  }),
];

/**
 * Stricter limiter for OTP / password-reset email triggers (counts all attempts including 200 OK to prevent SMTP bombing)
 */
export const otpEmailLimiter = [
  createRateLimiter({
    windowMs: authWindowMs,
    max: Math.min(authMax, 5),
    message: `Too many OTP email requests. Please try again after ${env.RATE_LIMIT.AUTH_WINDOW_MINUTES} minutes.`,
    prefix: 'rl:otp:acct:',
    keyGenerator: authAccountKeyGenerator,
    skipSuccessfulRequests: false,
  }),
  createRateLimiter({
    windowMs: authWindowMs,
    max: Math.max(authMax * 3, 30),
    message: `Too many OTP email requests from this network. Please try again after ${env.RATE_LIMIT.AUTH_WINDOW_MINUTES} minutes.`,
    prefix: 'rl:otp:ip:',
    keyGenerator: getNormalizedIp,
    skipSuccessfulRequests: false,
  }),
];

/**
 * Rate limiter for public reservation lookup by code to prevent enumeration
 */
export const reservationLookupLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many reservation lookup attempts. Please try again after 15 minutes.',
  prefix: 'rl:res:code:',
  keyGenerator: getNormalizedIp,
  skipSuccessfulRequests: false,
});

