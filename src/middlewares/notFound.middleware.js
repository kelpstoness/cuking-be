import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

export const notFound = (req, res, next) => {
  next(new AppError(`Resource not found: ${req.method} ${req.originalUrl}`, HttpStatus.NOT_FOUND));
};

