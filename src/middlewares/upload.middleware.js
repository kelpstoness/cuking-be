import multer from 'multer';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/**
 * Create a Multer instance configured for in-memory image uploads
 * @param {number} maxSizeMB
 */
const createMulterInstance = (maxSizeMB = 2) => {
  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxSizeMB * 1024 * 1024,
    },
    fileFilter: (req, file, cb) => {
      if (!ALLOWED_IMAGE_MIMES.includes(file.mimetype)) {
        return cb(
          new AppError(
            'Invalid file type. Only JPEG, PNG, WebP, and GIF images are allowed.',
            HttpStatus.BAD_REQUEST
          )
        );
      }
      cb(null, true);
    },
  });
};

/**
 * Format Multer errors into operational AppError
 */
const handleMulterError = (err, maxSizeMB, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError(`File size exceeds the maximum limit of ${maxSizeMB}MB`, HttpStatus.BAD_REQUEST)
      );
    }
    return next(new AppError(err.message, HttpStatus.BAD_REQUEST));
  }
  return next(err);
};

/**
 * Middleware to upload a single image file (reusable for avatar, shelter, promo, article cover, etc.)
 * @param {string} fieldName - Form-data field name (e.g. 'avatar')
 * @param {object} [options]
 * @param {number} [options.maxSizeMB=2]
 */
export const uploadSingleImage = (fieldName, { maxSizeMB = 2 } = {}) => {
  const upload = createMulterInstance(maxSizeMB).single(fieldName);

  return (req, res, next) => {
    upload(req, res, (err) => {
      if (err) {
        return handleMulterError(err, maxSizeMB, next);
      }
      next();
    });
  };
};

/**
 * Middleware to upload multiple image files (reusable for cat_photos, galleries, etc.)
 * @param {string} fieldName - Form-data field name (e.g. 'photos')
 * @param {object} [options]
 * @param {number} [options.maxCount=5]
 * @param {number} [options.maxSizeMB=5]
 */
export const uploadMultipleImages = (fieldName, { maxCount = 5, maxSizeMB = 5 } = {}) => {
  const upload = createMulterInstance(maxSizeMB).array(fieldName, maxCount);

  return (req, res, next) => {
    upload(req, res, (err) => {
      if (err) {
        return handleMulterError(err, maxSizeMB, next);
      }
      next();
    });
  };
};
