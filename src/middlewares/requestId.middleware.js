import crypto from 'crypto';
import { requestContext } from '../utils/logger.js';

const SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;

/**
 * Attach a unique request ID (reusing valid incoming X-Request-Id) and propagate via AsyncLocalStorage.
 */
export const requestIdMiddleware = (req, res, next) => {
  const incomingHeader = Array.isArray(req.headers['x-request-id'])
    ? req.headers['x-request-id'][0]
    : req.headers['x-request-id'];
  const trimmed = typeof incomingHeader === 'string' ? incomingHeader.trim() : '';
  const requestId = SAFE_REQUEST_ID_REGEX.test(trimmed)
    ? trimmed
    : crypto.randomBytes(4).toString('hex');

  req.requestId = requestId;
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  requestContext.run({ requestId }, next);
};
