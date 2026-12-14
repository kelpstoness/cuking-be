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

/**
 * Middleware that accepts single or multiple images under one or more field names
 * (e.g. 'images' or 'image', 'photos' or 'photo') and normalizes them into `req.imageBuffers`
 * @param {string[]} fieldNames
 * @param {object} [options]
 * @param {number} [options.maxCount=5]
 * @param {number} [options.maxSizeMB=5]
 */
export const uploadImageList = (
  fieldNames = ['images', 'image'],
  { maxCount = 5, maxSizeMB = 5, singleFields = [] } = {}
) => {
  const fieldsConfig = [
    ...fieldNames.map((name) => ({ name, maxCount })),
    ...singleFields.map((name) => ({ name, maxCount: 1 })),
  ];
  const upload = createMulterInstance(maxSizeMB).fields(fieldsConfig);

  return (req, res, next) => {
    upload(req, res, (err) => {
      if (err) {
        return handleMulterError(err, maxSizeMB, next);
      }

      const files = [];
      const singleImageBuffers = {};
      if (req.files && typeof req.files === 'object') {
        for (const name of fieldNames) {
          if (Array.isArray(req.files[name])) {
            files.push(...req.files[name]);
          }
        }
        for (const name of singleFields) {
          if (Array.isArray(req.files[name]) && req.files[name][0]?.buffer) {
            singleImageBuffers[name] = req.files[name][0].buffer;
          }
        }
      }

      req.uploadedFiles = files;
      req.imageBuffers = files.map((f) => f.buffer);
      req.singleImageBuffers = singleImageBuffers;
      if (files.length > 0 && !req.file) {
        req.file = files[0];
      }
      next();
    });
  };
};

const ALLOWED_SPREADSHEET_MIMES = [
  'text/csv',
  'application/csv',
  'text/plain',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
];

const ALLOWED_SPREADSHEET_EXTS = ['.csv', '.xls', '.xlsx'];

/**
 * Middleware to upload a single Excel (.xlsx/.xls) or CSV (.csv) spreadsheet file
 * @param {string} [fieldName='file']
 * @param {object} [options]
 * @param {number} [options.maxSizeMB=5]
 */
export const uploadSpreadsheetFile = (fieldName = 'file', { maxSizeMB = 5 } = {}) => {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxSizeMB * 1024 * 1024,
    },
    fileFilter: (req, file, cb) => {
      const lowerName = String(file.originalname || '').toLowerCase();
      const hasValidExt = ALLOWED_SPREADSHEET_EXTS.some((ext) => lowerName.endsWith(ext));
      const hasValidMime = ALLOWED_SPREADSHEET_MIMES.includes(file.mimetype);

      if (!hasValidExt && !hasValidMime) {
        return cb(
          new AppError(
            'Invalid file type. Only Excel (.xlsx, .xls) and CSV (.csv) files are allowed.',
            HttpStatus.BAD_REQUEST
          )
        );
      }
      cb(null, true);
    },
  }).single(fieldName);

  return (req, res, next) => {
    upload(req, res, (err) => {
      if (err) {
        return handleMulterError(err, maxSizeMB, next);
      }
      next();
    });
  };
};

const ALLOWED_KNOWLEDGE_EXTS = ['.txt', '.md'];
const ALLOWED_KNOWLEDGE_MIMES = [
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'application/octet-stream',
];

/**
 * Middleware to upload a single .txt or .md knowledge document file
 * @param {string} [fieldName='file']
 * @param {object} [options]
 * @param {number} [options.maxSizeMB=2]
 */
export const uploadKnowledgeFile = (fieldName = 'file', { maxSizeMB = 2 } = {}) => {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxSizeMB * 1024 * 1024,
    },
    fileFilter: (req, file, cb) => {
      const lowerName = String(file.originalname || '').toLowerCase();
      const hasValidExt = ALLOWED_KNOWLEDGE_EXTS.some((ext) => lowerName.endsWith(ext));
      const hasValidMime = ALLOWED_KNOWLEDGE_MIMES.includes(file.mimetype);

      if (!hasValidExt || !hasValidMime) {
        return cb(
          new AppError(
            'Invalid file type. Only plain text (.txt) and Markdown (.md) files are allowed.',
            HttpStatus.BAD_REQUEST
          )
        );
      }
      cb(null, true);
    },
  }).single(fieldName);

  return (req, res, next) => {
    upload(req, res, (err) => {
      if (err) {
        return handleMulterError(err, maxSizeMB, next);
      }
      next();
    });
  };
};
