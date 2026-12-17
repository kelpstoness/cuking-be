import { FaqRepository } from '../repositories/faq.repository.js';
import { redis } from '../config/redis.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';
import { RagService } from './rag.service.js';

const CACHE_KEY_PREFIX = 'faq:detail:';
const CACHE_TTL = 300; // 5 minutes

export class FaqService {
  static async getFaqs({ page = 1, limit = 20, category, isActive, search } = {}) {
    const offset = (page - 1) * limit;
    const { faqs, total } = await FaqRepository.findAll({
      limit,
      offset,
      category,
      isActive,
      search,
    });

    return {
      faqs,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getFaqById(id, { includeInactive = false } = {}) {
    const cacheKey = `${CACHE_KEY_PREFIX}${id}`;

    try {
      if (redis.status === 'ready') {
        const cached = await redis.get(cacheKey);
        if (cached) {
          logger.debug(`Cache hit for key: ${cacheKey}`);
          const parsed = JSON.parse(cached);
          if (!includeInactive && !parsed.is_active) {
            throw new AppError('FAQ not found', HttpStatus.NOT_FOUND);
          }
          return parsed;
        }
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.warn(`Redis get faq error: ${err.message}`);
    }

    const faq = await FaqRepository.findById(id);
    if (!faq || (!includeInactive && !faq.is_active)) {
      throw new AppError('FAQ not found', HttpStatus.NOT_FOUND);
    }

    try {
      if (redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(faq), 'EX', CACHE_TTL);
      }
    } catch (err) {
      logger.warn(`Redis set faq error: ${err.message}`);
    }

    return faq;
  }

  static async createFaq(faqData) {
    const created = await FaqRepository.create(faqData);

    if (created.is_active !== false) {
      void RagService.dispatchKnowledgeWebhook({
        event: 'knowledge.created',
        source: 'faqs',
        knowledgeId: created.id,
        updatedAt: created.updated_at,
      });
    }

    return created;
  }

  static async updateFaq(id, updateData) {
    const existing = await FaqRepository.findById(id);
    if (!existing) {
      throw new AppError('FAQ not found', HttpStatus.NOT_FOUND);
    }

    const updated = await FaqRepository.update(id, updateData);
    await this.invalidateCache(id);

    void RagService.dispatchKnowledgeWebhook({
      event: updated.is_active === false ? 'knowledge.deleted' : 'knowledge.updated',
      source: 'faqs',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return updated;
  }

  static async deleteFaq(id) {
    const existing = await FaqRepository.findById(id);
    if (!existing) {
      throw new AppError('FAQ not found', HttpStatus.NOT_FOUND);
    }

    await FaqRepository.delete(id);
    await this.invalidateCache(id);

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.deleted',
      source: 'faqs',
      knowledgeId: id,
    });

    return true;
  }

  static async invalidateCache(id) {
    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${id}`);
      }
    } catch (err) {
      logger.warn(`Redis del faq error: ${err.message}`);
    }
  }
}
