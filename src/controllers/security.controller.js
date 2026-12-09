import { readSecurityLogs, getSecuritySummary } from '../utils/securityLogger.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class SecurityController {
  /**
   * GET /api/v1/security/logs (Admin Only)
   */
  static async getLogs(req, res, next) {
    try {
      const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
      const { event, ip, level } = req.query;

      const logs = readSecurityLogs({ limit, event, ip, level });
      return ApiResponse.success(
        res,
        'Security logs retrieved successfully',
        logs,
        HttpStatus.OK,
        { limit, total: logs.length }
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/security/summary (Admin Only)
   */
  static async getSummary(req, res, next) {
    try {
      const summary = getSecuritySummary();
      return ApiResponse.success(
        res,
        'Security summary retrieved successfully',
        summary,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }
}
