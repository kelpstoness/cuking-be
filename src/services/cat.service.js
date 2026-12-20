import crypto from 'crypto';
import { CatRepository } from '../repositories/cat.repository.js';
import { ShelterRepository } from '../repositories/shelter.repository.js';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../config/cloudinary.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';
import { RagService } from './rag.service.js';

const CACHE_KEY_PREFIX = 'cat:detail:';
const CACHE_TTL = 300; // 5 minutes
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Compute age category from birth year per Data Dictionary rule:
 * Kitten (x < 1), Remaja (1 <= x < 3), Dewasa (x >= 3)
 */
export const computeAgeCategory = (birthYear, currentYear = new Date().getFullYear()) => {
  const age = Number(currentYear) - Number(birthYear);
  if (age < 1) return 'Kitten';
  if (age < 3) return 'Remaja';
  return 'Dewasa';
};

const normalizeBuffers = (fileOrBuffers) => {
  if (!fileOrBuffers) return [];
  if (Buffer.isBuffer(fileOrBuffers)) return [fileOrBuffers];
  if (Array.isArray(fileOrBuffers)) return fileOrBuffers.filter((b) => Buffer.isBuffer(b));
  return [];
};

const collectCatPhotoUrls = (cat) => {
  const urls = new Set();
  if (cat?.photo_url) urls.add(cat.photo_url);
  if (Array.isArray(cat?.photos)) {
    for (const p of cat.photos) {
      if (p?.photo_url) urls.add(p.photo_url);
    }
  }
  return [...urls];
};

export class CatService {
  /**
   * Prototype AI Recommendation Model webhook dispatcher for cat profile/status changes.
   * Non-fatal: logs warning instead of breaking Admin CRUD when AI server is offline.
   */
  static async dispatchCatModelEvent({ event, cat }) {
    // shortcut: prototype model webhook until AI matchmaking model service is live, extend payload when AI contract is finalized
    const payload = {
      event_id: crypto.randomUUID(),
      event,
      cat_id: cat?.id || null,
      cat_code: cat?.cat_code || null,
      status: cat?.status || null,
      updated_at: cat?.updated_at
        ? new Date(cat.updated_at).toISOString()
        : new Date().toISOString(),
    };

    const webhookUrl = env.AI_MODEL?.CAT_WEBHOOK_URL;
    if (!webhookUrl) {
      logger.info(
        `[CAT AI WEBHOOK PROTOTYPE] Event skipped (AI_CAT_WEBHOOK_URL unset): ${JSON.stringify(payload)}`
      );
      return { dispatched: false, skipped: true, prototype: true, payload };
    }

    const headers = { 'Content-Type': 'application/json' };
    if (env.AI_MODEL?.WEBHOOK_SECRET) {
      headers['x-ai-webhook-secret'] = env.AI_MODEL.WEBHOOK_SECRET;
    }
    if (env.AI_MODEL?.INBOUND_TOKEN) {
      headers.Authorization = `Bearer ${env.AI_MODEL.INBOUND_TOKEN}`;
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(env.AI_MODEL?.TIMEOUT_MS || 10000),
      });

      if (!response.ok) {
        logger.warn(
          `[CAT AI WEBHOOK PROTOTYPE] AI service returned ${response.status} for event ${payload.event_id} (${event})`
        );
        return { dispatched: false, prototype: true, status: response.status, payload };
      }

      logger.info(
        `[CAT AI WEBHOOK PROTOTYPE] Sent ${event} (event_id=${payload.event_id}) to AI service`
      );
      return { dispatched: true, prototype: true, status: response.status, payload };
    } catch (err) {
      logger.warn(
        `[CAT AI WEBHOOK PROTOTYPE] Failed to send ${event} (${payload.event_id}): ${err.message}`
      );
      return { dispatched: false, prototype: true, error: err.message, payload };
    }
  }

  static async getCats({
    page = 1,
    limit = 12,
    status,
    ageCategory,
    gender,
    isInCafe,
    energyLevel,
    shelterId,
    includeDeceased = false,
    search,
    sortBy,
    sortOrder,
  } = {}) {
    const offset = (page - 1) * limit;
    const { cats, total } = await CatRepository.findAll({
      limit,
      offset,
      status,
      ageCategory,
      gender,
      isInCafe,
      energyLevel,
      shelterId,
      includeDeceased,
      search,
      sortBy,
      sortOrder,
    });

    return {
      cats,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getCatByIdOrCode(idOrCode) {
    const key = String(idOrCode || '').trim();
    const isUuid = UUID_REGEX.test(key);
    const normalizedKey = isUuid ? key.toLowerCase() : key.toUpperCase();
    const cacheKey = `${CACHE_KEY_PREFIX}${normalizedKey}`;

    try {
      if (redis.status === 'ready') {
        const cached = await redis.get(cacheKey);
        if (cached) {
          logger.debug(`Cache hit for key: ${cacheKey}`);
          return JSON.parse(cached);
        }
      }
    } catch (err) {
      logger.warn(`Redis get cat error: ${err.message}`);
    }

    const cat = isUuid
      ? await CatRepository.findById(normalizedKey)
      : await CatRepository.findByCatCode(normalizedKey);

    if (!cat) {
      throw new AppError('Cat not found', HttpStatus.NOT_FOUND);
    }

    try {
      if (redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(cat), 'EX', CACHE_TTL);
      }
    } catch (err) {
      logger.warn(`Redis set cat error: ${err.message}`);
    }

    return cat;
  }

  static async uploadCatPhotos(buffers) {
    const uploadedList = await Promise.all(
      buffers.map((buf) =>
        uploadImageBuffer(buf, {
          folder: 'cat-cafe/cats',
          transformation: [{ width: 1200, height: 1200, crop: 'limit' }, { quality: 'auto' }],
        })
      )
    );
    return uploadedList.map((u) => u.url);
  }

  static async createCat(catData, fileOrBuffers) {
    if (catData.shelter_id) {
      const shelter = await ShelterRepository.findById(catData.shelter_id);
      if (!shelter) {
        throw new AppError('Referenced shelter not found', HttpStatus.NOT_FOUND);
      }
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    let photoUrls = Array.isArray(catData.photo_urls)
      ? [...catData.photo_urls]
      : catData.photo_url
        ? [catData.photo_url]
        : [];

    if (buffers.length > 0) {
      photoUrls = await this.uploadCatPhotos(buffers);
    }

    if (photoUrls.length === 0) {
      throw new AppError(
        'At least one cat photo is required (upload image files or provide photo_url / photo_urls)',
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }

    let catCode = catData.cat_code;
    if (catCode) {
      const duplicate = await CatRepository.findByCatCode(catCode);
      if (duplicate) {
        throw new AppError(`Cat code ${catCode} already exists`, HttpStatus.CONFLICT);
      }
    } else {
      catCode = await CatRepository.getNextCatCode();
    }

    const { photo_urls: _ignoredPhotoUrls, ...restData } = catData;
    const payload = {
      ...restData,
      cat_code: catCode,
      photo_url: photoUrls[0],
      age_category: catData.age_category || computeAgeCategory(catData.birth_year),
    };

    const created = await CatRepository.create(payload, photoUrls);
    const syncResult = await this.dispatchCatModelEvent({
      event: 'cat.created',
      cat: created,
    });

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.created',
      source: 'cats',
      knowledgeId: created.id,
      updatedAt: created.updated_at,
    });

    return {
      ...created,
      sync_event: syncResult.payload,
    };
  }

  static async updateCat(id, updateData, fileOrBuffers) {
    const existing = await CatRepository.findById(id);
    if (!existing) {
      throw new AppError('Cat not found', HttpStatus.NOT_FOUND);
    }

    if (updateData.shelter_id) {
      const shelter = await ShelterRepository.findById(updateData.shelter_id);
      if (!shelter) {
        throw new AppError('Referenced shelter not found', HttpStatus.NOT_FOUND);
      }
    }

    const effectiveBirthYear = updateData.birth_year ?? existing.birth_year;
    const effectiveDeceasedDate =
      updateData.deceased_date !== undefined ? updateData.deceased_date : existing.deceased_date;

    if (effectiveDeceasedDate) {
      const deceasedYear = Number(String(effectiveDeceasedDate).slice(0, 4));
      if (deceasedYear < Number(effectiveBirthYear)) {
        throw new AppError(
          'YEAR(deceased_date) cannot be earlier than birth_year',
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }
    }

    if (updateData.cat_code && updateData.cat_code !== existing.cat_code) {
      const duplicate = await CatRepository.findByCatCode(updateData.cat_code);
      if (duplicate && duplicate.id !== id) {
        throw new AppError(`Cat code ${updateData.cat_code} already exists`, HttpStatus.CONFLICT);
      }
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const { photo_urls: inputPhotoUrls, photo_url: inputPhotoUrl, ...restUpdate } = updateData;
    const payload = { ...restUpdate };

    if (updateData.birth_year !== undefined && updateData.age_category === undefined) {
      payload.age_category = computeAgeCategory(updateData.birth_year);
    }

    let replacePhotoUrls = null;
    let oldPhotosToDelete = [];

    if (buffers.length > 0) {
      replacePhotoUrls = await this.uploadCatPhotos(buffers);
      payload.photo_url = replacePhotoUrls[0];
      oldPhotosToDelete = collectCatPhotoUrls(existing);
    } else if (Array.isArray(inputPhotoUrls) && inputPhotoUrls.length > 0) {
      replacePhotoUrls = inputPhotoUrls;
      payload.photo_url = inputPhotoUrls[0];
    } else if (inputPhotoUrl) {
      replacePhotoUrls = [inputPhotoUrl];
      payload.photo_url = inputPhotoUrl;
    }

    const updated = await CatRepository.update(id, payload, replacePhotoUrls);

    for (const oldUrl of oldPhotosToDelete) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache([id, existing.cat_code, updated.cat_code]);

    const eventName =
      updateData.status && updateData.status !== existing.status
        ? 'cat.status_changed'
        : 'cat.updated';

    const syncResult = await this.dispatchCatModelEvent({
      event: eventName,
      cat: updated,
    });

    void RagService.dispatchKnowledgeWebhook({
      event: updated.deceased_date ? 'knowledge.deleted' : 'knowledge.updated',
      source: 'cats',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return {
      ...updated,
      sync_event: syncResult.payload,
    };
  }

  static async updateCatStatus(id, { status, is_in_cafe, deceased_date }) {
    const existing = await CatRepository.findById(id);
    if (!existing) {
      throw new AppError('Cat not found', HttpStatus.NOT_FOUND);
    }

    if (deceased_date) {
      const deceasedYear = Number(String(deceased_date).slice(0, 4));
      if (deceasedYear < Number(existing.birth_year)) {
        throw new AppError(
          'YEAR(deceased_date) cannot be earlier than birth_year',
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }
    }

    const payload = { status };
    if (is_in_cafe !== undefined) {
      payload.is_in_cafe = is_in_cafe;
    } else if (status === 'Diadopsi') {
      payload.is_in_cafe = 'Tidak';
    }
    if (deceased_date !== undefined) {
      payload.deceased_date = deceased_date;
    }

    const updated = await CatRepository.update(id, payload, null);
    await this.invalidateCache([id, existing.cat_code]);

    const syncResult = await this.dispatchCatModelEvent({
      event: 'cat.status_changed',
      cat: updated,
    });

    void RagService.dispatchKnowledgeWebhook({
      event: updated.deceased_date ? 'knowledge.deleted' : 'knowledge.updated',
      source: 'cats',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return {
      ...updated,
      sync_event: syncResult.payload,
    };
  }

  static async updateCatPhotos(id, fileOrBuffers) {
    const existing = await CatRepository.findById(id);
    if (!existing) {
      throw new AppError('Cat not found', HttpStatus.NOT_FOUND);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    if (buffers.length === 0) {
      throw new AppError(
        'Cat photo image file is required (field name: photo or photos)',
        HttpStatus.BAD_REQUEST
      );
    }

    const oldPhotos = collectCatPhotoUrls(existing);
    const newUrls = await this.uploadCatPhotos(buffers);

    const updated = await CatRepository.update(id, { photo_url: newUrls[0] }, newUrls);

    for (const oldUrl of oldPhotos) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache([id, existing.cat_code]);

    const syncResult = await this.dispatchCatModelEvent({
      event: 'cat.updated',
      cat: updated,
    });

    return {
      ...updated,
      sync_event: syncResult.payload,
    };
  }

  static async deleteCat(id) {
    const existing = await CatRepository.findById(id);
    if (!existing) {
      throw new AppError('Cat not found', HttpStatus.NOT_FOUND);
    }

    const photosToDelete = collectCatPhotoUrls(existing);
    await CatRepository.delete(id);

    for (const url of photosToDelete) {
      await deleteImageByUrl(url);
    }

    await this.invalidateCache([id, existing.cat_code]);

    await this.dispatchCatModelEvent({
      event: 'cat.deleted',
      cat: existing,
    });

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.deleted',
      source: 'cats',
      knowledgeId: id,
    });

    return true;
  }

  static async getAiFeed({ status, updatedAfter, includeDeceased = false } = {}) {
    const cats = await CatRepository.findForAiFeed({ status, updatedAfter, includeDeceased });
    return {
      total_cats: cats.length,
      generated_at: new Date().toISOString(),
      cats,
    };
  }

  static async getAiFeedById(idOrCode) {
    const cat = await this.getCatByIdOrCode(idOrCode);
    const { shelter: _shelter, photos: _photos, ...feedFields } = cat;
    return feedFields;
  }

  static async invalidateCache(keys = []) {
    try {
      if (redis.status !== 'ready') return;
      const cacheKeys = [...new Set(keys.filter(Boolean))].map((k) => {
        const str = String(k).trim();
        return `${CACHE_KEY_PREFIX}${UUID_REGEX.test(str) ? str.toLowerCase() : str.toUpperCase()}`;
      });
      if (cacheKeys.length > 0) {
        await redis.del(...cacheKeys);
      }
    } catch (err) {
      logger.warn(`Redis del cat error: ${err.message}`);
    }
  }
}
