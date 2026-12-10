import { DashboardRepository } from '../repositories/dashboard.repository.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class DashboardController {
  /**
   * GET /api/v1/dashboard/summary (Admin Only)
   */
  static async getSummary(req, res, next) {
    try {
      const summary = await DashboardRepository.getSummary();
      return ApiResponse.success(
        res,
        'Admin dashboard summary retrieved successfully',
        summary,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }
}
