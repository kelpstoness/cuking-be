import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';
import { logger } from '../utils/logger.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

cloudinary.config({
  cloud_name: env.CLOUDINARY.CLOUD_NAME,
  api_key: env.CLOUDINARY.API_KEY,
  api_secret: env.CLOUDINARY.API_SECRET,
  secure: true,
});

/**
 * Upload an image buffer to Cloudinary using upload_stream
 * @param {Buffer} buffer - File buffer from Multer memoryStorage
 * @param {object} [options]
 * @param {string} [options.folder='cat-cafe/uploads'] - Cloudinary folder path
 * @param {Array<object>} [options.transformation] - Optional Cloudinary transformations
 * @returns {Promise<{ url: string, public_id: string }>}
 */
export const uploadImageBuffer = (
  buffer,
  { folder = 'cat-cafe/uploads', transformation, format = 'webp' } = {}
) => {
  if (!env.CLOUDINARY.CLOUD_NAME || !env.CLOUDINARY.API_KEY || !env.CLOUDINARY.API_SECRET) {
    throw new AppError(
      'Cloudinary credentials are not configured on the server',
      HttpStatus.INTERNAL_SERVER_ERROR
    );
  }

  return new Promise((resolve, reject) => {
    const uploadOptions = {
      folder,
      resource_type: 'image',
      format,
      ...(transformation ? { transformation } : {}),
    };

    const stream = cloudinary.uploader.upload_stream(uploadOptions, (error, result) => {
      if (error) {
        logger.error(`Cloudinary upload failed: ${error.message}`);
        return reject(new AppError('Failed to upload image to cloud storage', HttpStatus.INTERNAL_SERVER_ERROR));
      }

      resolve({
        url: result.secure_url,
        public_id: result.public_id,
        width: result.width ?? null,
        height: result.height ?? null,
      });
    });

    stream.end(buffer);
  });
};

/**
 * Extract Cloudinary public_id from a secure_url
 * @param {string} url
 * @returns {string | null}
 */
export const extractPublicIdFromUrl = (url) => {
  if (!url || !url.includes('res.cloudinary.com')) {
    return null;
  }

  try {
    const match = url.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
};

/**
 * Best-effort delete of an existing Cloudinary image by its URL
 * Safely ignores non-Cloudinary URLs (e.g., Google OAuth avatar URLs)
 * @param {string} url
 */
export const deleteImageByUrl = async (url) => {
  const publicId = extractPublicIdFromUrl(url);
  if (!publicId) return false;

  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    logger.debug(`Deleted old Cloudinary image: ${publicId}`);
    return true;
  } catch (error) {
    logger.warn(`Failed to delete old Cloudinary image (${publicId}): ${error.message}`);
    return false;
  }
};

export { cloudinary };
