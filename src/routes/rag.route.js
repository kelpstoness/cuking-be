import { Router } from 'express';
import { RagController } from '../controllers/rag.controller.js';
import { authenticate, authorize, verifyRagSecret } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadKnowledgeFile } from '../middlewares/upload.middleware.js';
import {
  createKnowledgeSchema,
  updateKnowledgeSchema,
  knowledgeIdParamSchema,
} from '../validations/rag.validation.js';

const router = Router();

// RAG Feed & single document lookup (consumed by AI Chatbot service with RAG_WEBHOOK_SECRET)
router.get('/documents', verifyRagSecret, RagController.getDocuments);
router.get(
  '/knowledge/:id',
  verifyRagSecret,
  validate(knowledgeIdParamSchema, 'params'),
  RagController.getKnowledgeById
);

// Admin-only Knowledge Base CRUD (triggers webhook event to AI service)
router.get('/knowledge', authenticate, authorize('admin'), RagController.getAllKnowledge);
router.post(
  '/knowledge',
  authenticate,
  authorize('admin'),
  uploadKnowledgeFile('file', { maxSizeMB: 2 }),
  validate(createKnowledgeSchema, 'body'),
  RagController.createKnowledge
);
router.put(
  '/knowledge/:id',
  authenticate,
  authorize('admin'),
  validate(knowledgeIdParamSchema, 'params'),
  uploadKnowledgeFile('file', { maxSizeMB: 2 }),
  validate(updateKnowledgeSchema, 'body'),
  RagController.updateKnowledge
);
router.delete(
  '/knowledge/:id',
  authenticate,
  authorize('admin'),
  validate(knowledgeIdParamSchema, 'params'),
  RagController.deleteKnowledge
);

export default router;
