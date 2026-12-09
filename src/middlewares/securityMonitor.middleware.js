import { detectSuspiciousRequest, logSecurityEvent } from '../utils/securityLogger.js';

/**
 * Passive security probe monitor: logs obvious path scanning (.env, .git, wp-admin, ../)
 * and SQLi/XSS query signatures with client IP without adding DB overhead.
 */
export const securityMonitor = (req, res, next) => {
  const { matched, reason } = detectSuspiciousRequest(req);
  if (matched) {
    void logSecurityEvent({
      event: 'SUSPICIOUS_PROBE',
      req,
      status: 0,
      message: reason,
    });
  }
  next();
};
