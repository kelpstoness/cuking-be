import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  // Handle malformed JSON body from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    logger.warn(`[Client Error] 400 - Invalid JSON payload - ${req.method} ${req.originalUrl}`);
    return ApiResponse.error(res, 'Invalid JSON payload in request body', HttpStatus.BAD_REQUEST);
  }

  const statusCode = err.statusCode || HttpStatus.INTERNAL_SERVER_ERROR;
  const message = err.isOperational ? err.message : 'Internal Server Error';

  if (!err.isOperational || statusCode >= 500) {
    logger.error(`[Unhandled Error] ${err.message}`, {
      stack: err.stack,
      url: req.originalUrl,
      method: req.method,
    });
  } else {
    logger.warn(`[Client Error] ${statusCode} - ${err.message} - ${req.method} ${req.originalUrl}`);
  }

  const errors = err.errors || (env.NODE_ENV === 'development' ? { stack: err.stack } : null);

  return ApiResponse.error(res, message, statusCode, errors);
};

