import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { getClientIp, logSecurityEvent } from '../utils/securityLogger.js';

const mapDatabaseError = (err) => {
  if (!err || typeof err.code !== 'string') return null;

  if (err.code === '23503') {
    const context = `${err.table || ''} ${err.detail || ''} ${err.constraint || ''}`.toLowerCase();
    const message = context.includes('adoption_tickets')
      ? 'Data masih digunakan oleh riwayat pengajuan adopsi; ubah statusnya saja alih-alih menghapus.'
      : 'Data tidak dapat dihapus atau diubah karena masih digunakan oleh data lain.';
    return { statusCode: HttpStatus.CONFLICT, message };
  }
  if (err.code === '23505') {
    return { statusCode: HttpStatus.CONFLICT, message: 'Data sudah terdaftar (duplikat).' };
  }
  if (err.code === '22P02') {
    return { statusCode: HttpStatus.BAD_REQUEST, message: 'Format ID atau parameter tidak valid.' };
  }
  return null;
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  const ip = getClientIp(req);

  // Handle malformed JSON body from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    logger.warn(`[Client Error] 400 - ip=${ip} - Invalid JSON payload - ${req.method} ${req.originalUrl}`);
    return ApiResponse.error(res, 'Invalid JSON payload in request body', HttpStatus.BAD_REQUEST);
  }

  const dbError = !err.isOperational ? mapDatabaseError(err) : null;
  const statusCode = dbError?.statusCode || err.statusCode || HttpStatus.INTERNAL_SERVER_ERROR;
  const message = dbError?.message || (err.isOperational ? err.message : 'Internal Server Error');
  const code = err.isOperational && err.code ? err.code : null;

  if (!dbError && (!err.isOperational || statusCode >= 500)) {
    logger.error(`[Unhandled Error] ${err.message}`, {
      stack: err.stack,
      url: req.originalUrl,
      method: req.method,
      ip,
    });
  } else {
    logger.warn(`[Client Error] ${statusCode} - ip=${ip} - ${err.message} - ${req.method} ${req.originalUrl}`);
  }

  if (statusCode === HttpStatus.UNAUTHORIZED && !err.skipSecurityLog) {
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

  return ApiResponse.error(res, message, statusCode, errors, code);
};

