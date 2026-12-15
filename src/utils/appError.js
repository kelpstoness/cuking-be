export class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} statusCode
   * @param {any} [errors]
   * @param {string | null} [code]
   */
  constructor(message, statusCode = 500, errors = null, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    this.errors = errors;
    this.code = code;

    Error.captureStackTrace(this, this.constructor);
  }
}

