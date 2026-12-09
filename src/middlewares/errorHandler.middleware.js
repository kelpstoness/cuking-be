import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { getClientIp, logSecurityEvent } from '../utils/securityLogger.js';

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  const ip = getClientIp(req);

  // Handle malformed JSON body from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    logger.warn(`[Client Error] 400 - ip=${ip} - Invalid JSON payload - ${req.method} ${req.originalUrl}`);
    return ApiResponse.error(res, 'Invalid JSON payload in request body', HttpStatus.BAD_REQUEST);
  }

  const statusCode = err.statusCode || HttpStatus.INTERNAL_SERVER_ERROR;
  const message = err.isOperational ? err.message : 'Internal Server Error';

  if (!err.isOperational || statusCode >= 500) {
    logger.error(`[Unhandled Error] ${err.message}`, {
      stack: err.stack,
      url: req.originalUrl,
      method: req.method,
      ip,
    });
  } else {
    logger.warn(`[Client Error] ${statusCode} - ip=${ip} - ${err.message} - ${req.method} ${req.originalUrl}`);
  }

  if (statusCode === HttpStatus.UNAUTHORIZED) {
    const isReuse = String(message).toLowerCase().includes('reuse');
    const safeMeta =
      typeof req.body?.email === 'string' ? { target_email: req.body.email.trim().toLowerCase() } : {};
    void logSecurityEvent({
      event: isReuse ? 'REFRESH_TOKEN_REUSE' : 'AUTH_FAILED',
      req,
      status: statusCode,
      message,
      meta: safeMeta,
    });
  } else if (statusCode === HttpStatus.FORBIDDEN) {
    void logSecurityEvent({
      event: 'ACCESS_FORBIDDEN',
      req,
      status: statusCode,
      message,
    });
  }

  const errors = err.errors || (env.NODE_ENV === 'development' ? { stack: err.stack } : null);

  return ApiResponse.error(res, message, statusCode, errors);
};

