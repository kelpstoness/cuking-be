import { RagService } from '../services/rag.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class RagController {
  /**
   * GET /api/v1/rag/documents (Public / AI Service)
   */
  static async getDocuments(req, res, next) {
    try {
      const { sources, updated_after: updatedAfter } = req.query;
      const result = await RagService.getRagDocuments({ sources, updatedAfter });
      return ApiResponse.success(
        res,
        'RAG documents retrieved successfully',
        result,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/rag/knowledge (Admin Only)
   */
  static async getAllKnowledge(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const category = req.query.category;
      const search = req.query.search;

      let isActive;
      if (req.query.is_active === 'true') isActive = true;
      else if (req.query.is_active === 'false') isActive = false;

      const result = await RagService.getKnowledgeList({
        page,
        limit,
        category,
        isActive,
        search,
      });

      return ApiResponse.success(
        res,
        'Chatbot knowledge list retrieved successfully',
        result.items,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/rag/knowledge/:id (Public / AI Service)
   */
  static async getKnowledgeById(req, res, next) {
    try {
      const knowledge = await RagService.getKnowledgeById(req.params.id);
      return ApiResponse.success(
        res,
        'Chatbot knowledge retrieved successfully',
        knowledge,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/rag/knowledge (Admin Only)
   */
  static async createKnowledge(req, res, next) {
    try {
      const created = await RagService.createKnowledge(req.body, req.file || null, req.user?.id);
      return ApiResponse.success(
        res,
        'Chatbot knowledge created successfully',
        created,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/rag/knowledge/:id (Admin Only)
   */
  static async updateKnowledge(req, res, next) {
    try {
      const updated = await RagService.updateKnowledge(
        req.params.id,
        req.body,
        req.file || null,
        req.user?.id
      );
      return ApiResponse.success(
        res,
        'Chatbot knowledge updated successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/rag/knowledge/:id (Admin Only)
   */
  static async deleteKnowledge(req, res, next) {
    try {
      const result = await RagService.deleteKnowledge(req.params.id);
      return ApiResponse.success(
        res,
        'Chatbot knowledge deleted successfully',
        result,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }
}
