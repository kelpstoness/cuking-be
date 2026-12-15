import { ArticleService } from '../services/article.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class ArticleController {
  /**
   * GET /api/v1/articles
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const category = req.query.category;
      const isAdmin = req.user?.role === 'admin';
      const status = isAdmin ? req.query.status : 'Published';
      const search = req.query.search;
      const tag = req.query.tag;

      const result = await ArticleService.getArticles({
        page,
        limit,
        category,
        status,
        search,
        tag,
      });

      return ApiResponse.success(
        res,
        'Articles retrieved successfully',
        result.articles,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/articles/:idOrSlug
   */
  static async getByIdOrSlug(req, res, next) {
    try {
      const includeDraft = req.user?.role === 'admin';
      const article = await ArticleService.getArticleByIdOrSlug(req.params.idOrSlug, {
        includeDraft,
      });
      return ApiResponse.success(res, 'Article retrieved successfully', article, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/articles (Admin only)
   */
  static async create(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const newArticle = await ArticleService.createArticle(req.body, buffers, req.user?.id);
      return ApiResponse.success(
        res,
        'Article created successfully',
        newArticle,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/articles/:id (Admin only)
   */
  static async update(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const updatedArticle = await ArticleService.updateArticle(req.params.id, req.body, buffers);
      return ApiResponse.success(
        res,
        'Article updated successfully',
        updatedArticle,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/articles/:id/images (Admin only)
   */
  static async updateImages(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length
        ? req.imageBuffers
        : req.file?.buffer
          ? [req.file.buffer]
          : [];

      if (buffers.length === 0) {
        throw new AppError(
          'Article image file is required (field name: images or image)',
          HttpStatus.BAD_REQUEST
        );
      }

      const updatedArticle = await ArticleService.updateArticleImages(req.params.id, buffers);
      return ApiResponse.success(
        res,
        'Article images updated successfully',
        updatedArticle,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/articles/content-images (Admin only)
   */
  static async uploadContentImages(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length
        ? req.imageBuffers
        : req.file?.buffer
          ? [req.file.buffer]
          : [];

      if (buffers.length === 0) {
        throw new AppError(
          'Article content image file is required (field name: image, images, or file)',
          HttpStatus.BAD_REQUEST
        );
      }

      const images = await ArticleService.uploadContentImages(buffers);
      return ApiResponse.success(
        res,
        'Article content images uploaded successfully',
        {
          url: images[0].url,
          public_id: images[0].public_id,
          width: images[0].width,
          height: images[0].height,
          images,
        },
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/articles/:id (Admin only)
   */
  static async delete(req, res, next) {
    try {
      await ArticleService.deleteArticle(req.params.id);
      return ApiResponse.success(res, 'Article deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
