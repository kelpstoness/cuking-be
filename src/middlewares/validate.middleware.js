import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

/**
 * Higher-order middleware to validate incoming request parts using a Zod schema.
 * @param {import('zod').ZodSchema} schema
 * @param {'body' | 'query' | 'params'} [source='body']
 */
export const validate = (schema, source = 'body') => {
  return async (req, res, next) => {
    try {
      const parsed = await schema.parseAsync(req[source]);
      req[source] = parsed;
      next();
    } catch (error) {
      if (error.errors) {
        const formattedErrors = error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message,
        }));
        return next(new AppError('Validation failed', HttpStatus.UNPROCESSABLE_ENTITY, formattedErrors));
      }
      next(error);
    }
  };
};

