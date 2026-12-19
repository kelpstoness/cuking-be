import {
  fetchWaSessionStatus,
  resetWaSession,
  sendWaTestMessage,
} from '../utils/waWebhook.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class WhatsAppController {
  /**
   * GET /api/v1/whatsapp/status (Admin only)
   */
  static async getStatus(_req, res, next) {
    try {
      const data = await fetchWaSessionStatus();
      return ApiResponse.success(res, 'WhatsApp status retrieved successfully', data, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/whatsapp/reset (Admin only)
   */
  static async resetSession(_req, res, next) {
    try {
      const data = await resetWaSession();
      return ApiResponse.success(
        res,
        'WhatsApp session reset initiated. Scan the new QR code shortly.',
        data,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/whatsapp/test (Admin only)
   */
  static async sendTest(req, res, next) {
    try {
      const data = await sendWaTestMessage(req.body);
      return ApiResponse.success(res, 'Test WhatsApp message sent successfully', data, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
