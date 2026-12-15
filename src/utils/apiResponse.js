import { HttpStatus } from '../constants/httpStatus.js';

export class ApiResponse {
  /**
   * Success response wrapper
   * @param {import('express').Response} res
   * @param {string} message
   * @param {any} data
   * @param {number} statusCode
   * @param {object} [meta]
   */
  static success(res, message = 'Success', data = null, statusCode = HttpStatus.OK, meta = undefined) {
    const payload = {
      success: true,
      message,
      data,
    };

    if (meta) {
      payload.meta = meta;
    }

    return res.status(statusCode).json(payload);
  }

  /**
   * Error response wrapper
   * @param {import('express').Response} res
   * @param {string} message
   * @param {number} statusCode
   * @param {any} [errors]
   * @param {string | null} [code]
   */
  static error(
    res,
    message = 'An error occurred',
    statusCode = HttpStatus.INTERNAL_SERVER_ERROR,
    errors = null,
    code = null
  ) {
    const payload = {
      success: false,
      message,
    };

    if (code) {
      payload.code = code;
    }

    if (errors) {
      payload.errors = errors;
    }

    const requestId = res?.locals?.requestId || res?.req?.requestId;
    if (requestId) {
      payload.request_id = requestId;
    }

    return res.status(statusCode).json(payload);
  }
}

