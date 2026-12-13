import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AuthService } from '../services/auth.service.js';
import { UserRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

/**
 * Authentication middleware
 * Verifies Bearer JWT token and attaches user to req.user
 */
export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      const missingErr = new AppError('Authentication token is missing', HttpStatus.UNAUTHORIZED);
      missingErr.skipSecurityLog = true;
      throw missingErr;
    }

    const token = authHeader.split(' ')[1];

    // Check if token is blacklisted (logged out)
    const isBlacklisted = await AuthService.isTokenBlacklisted(token);
    if (isBlacklisted) {
      throw new AppError('Token is no longer valid. Please login again.', HttpStatus.UNAUTHORIZED);
    }

    // Verify token
    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT.SECRET);
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        throw new AppError('Token has expired. Please login again.', HttpStatus.UNAUTHORIZED);
      }
      throw new AppError('Invalid authentication token', HttpStatus.UNAUTHORIZED);
    }

    // Verify active user directly against PostgreSQL so stale Redis cache never triggers FK 500s
    const user = await UserRepository.findById(decoded.id);
    if (!user) {
      throw new AppError(
        'User belonging to this token no longer exists. Please login again.',
        HttpStatus.UNAUTHORIZED
      );
    }

    req.user = user;
    req.token = token;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Optional authentication middleware
 * Attaches req.user if a valid Bearer JWT token is provided; silently continues as guest otherwise
 */
export const optionalAuthenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.split(' ')[1];
    const isBlacklisted = await AuthService.isTokenBlacklisted(token);
    if (isBlacklisted) {
      return next();
    }

    const decoded = jwt.verify(token, env.JWT.SECRET);
    const user = await UserRepository.findById(decoded.id);
    if (user) {
      req.user = user;
      req.token = token;
    }
    return next();
  } catch {
    return next();
  }
};

/**
 * Role-based authorization middleware (RBAC)
 * @param  {...string} roles - e.g. 'admin', 'user'
 */
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Unauthorized access', HttpStatus.UNAUTHORIZED));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(
          `Forbidden: You do not have permission to perform this action (${req.user.role})`,
          HttpStatus.FORBIDDEN
        )
      );
    }

    next();
  };
};

const createWebhookSecretVerifier =
  ({ getExpectedSecret, envName, label, headerNames }) =>
  (req, res, next) => {
    const expectedSecret = getExpectedSecret();
    if (!expectedSecret) {
      return next(
        new AppError(`${envName} is not configured on the server`, HttpStatus.SERVICE_UNAVAILABLE)
      );
    }

    const providedSecret = headerNames.map((h) => req.headers[h]).find(Boolean);
    if (!providedSecret || typeof providedSecret !== 'string') {
      return next(new AppError(`Missing or invalid ${label} webhook secret`, HttpStatus.UNAUTHORIZED));
    }

    const providedBuf = Buffer.from(providedSecret, 'utf-8');
    const expectedBuf = Buffer.from(expectedSecret, 'utf-8');

    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return next(new AppError(`Missing or invalid ${label} webhook secret`, HttpStatus.UNAUTHORIZED));
    }

    return next();
  };

/**
 * Verify shared RAG secret header (`x-rag-webhook-secret`) for AI Chatbot service endpoints
 */
export const verifyRagSecret = createWebhookSecretVerifier({
  getExpectedSecret: () => env.RAG?.WEBHOOK_SECRET,
  envName: 'RAG_WEBHOOK_SECRET',
  label: 'RAG',
  headerNames: ['x-rag-webhook-secret'],
});

/**
 * Verify shared AI Recommendation Model secret header (`x-ai-webhook-secret`)
 */
export const verifyAiModelSecret = createWebhookSecretVerifier({
  getExpectedSecret: () => env.AI_MODEL?.WEBHOOK_SECRET,
  envName: 'AI_WEBHOOK_SECRET',
  label: 'AI',
  headerNames: ['x-ai-webhook-secret'],
});
