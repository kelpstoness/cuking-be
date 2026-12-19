import { SiteSettingRepository } from '../repositories/siteSetting.repository.js';
import { redis } from '../config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../config/cloudinary.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';
import { RagService } from './rag.service.js';

const CACHE_KEY = 'site:settings:singleton';
const CACHE_TTL = 300; // 5 minutes

const DEFAULT_SETTINGS = {
  cafe_name: 'Bilik Kucing — Cat Cafe & Eatery',
  tagline: 'Tempat Nongkrong Hangat, Bermain Bersama Anabul, & Rumah Awal Adopsi Kucing Impianmu',
  logo_url: 'https://bilikkucing.com/brand/logo-header-240.webp',
  hero_image_urls: JSON.stringify([]),
  address: 'Depok, Jawa Barat, Indonesia',
  google_maps_url: 'https://maps.google.com',
  opening_hours: 'Selasa - Minggu: 10.00 - 21.00 WIB (Senin Tutup)',
  whatsapp_number: '6281234567890',
  email_contact: 'halo@bilikkucing.com',
  instagram_handle: '@bilikkucing.catcafe',
  chatbot_knowledge_base:
    'Bilik Kucing adalah Cat Cafe & Eatery sekaligus pusat adopsi kucing rescue bekerja sama dengan mitra shelter.',
  default_meta_title: 'Bilik Kucing — Cat Cafe & Eatery',
  default_meta_description:
    'Kunjungi Bilik Kucing Cat Cafe & Eatery untuk bersantai bersama anabul atau temukan kucing adopsi impianmu.',
};

const normalizeBuffers = (fileOrBuffers) => {
  if (!fileOrBuffers) return [];
  if (Buffer.isBuffer(fileOrBuffers)) return [fileOrBuffers];
  if (Array.isArray(fileOrBuffers)) return fileOrBuffers.filter((b) => Buffer.isBuffer(b));
  return [];
};

const uploadSiteLogo = (logoBuffer) =>
  uploadImageBuffer(logoBuffer, {
    folder: 'cat-cafe/site-settings',
    format: 'png',
    transformation: [{ width: 600, height: 600, crop: 'limit' }, { quality: 'auto' }],
  });

export class SiteSettingService {
  /**
   * Get singleton site settings (auto-initializes default row if table is empty)
   */
  static async getSettings() {
    try {
      if (redis.status === 'ready') {
        const cached = await redis.get(CACHE_KEY);
        if (cached) {
          logger.debug(`Cache hit for key: ${CACHE_KEY}`);
          return JSON.parse(cached);
        }
      }
    } catch (err) {
      logger.warn(`Redis get site settings error: ${err.message}`);
    }

    let settings = await SiteSettingRepository.getFirst();
    if (!settings) {
      settings = await SiteSettingRepository.create(DEFAULT_SETTINGS);
    }

    try {
      if (redis.status === 'ready') {
        await redis.set(CACHE_KEY, JSON.stringify(settings), 'EX', CACHE_TTL);
      }
    } catch (err) {
      logger.warn(`Redis set site settings error: ${err.message}`);
    }

    return settings;
  }

  /**
   * Update singleton site settings
   */
  static async updateSettings(updateData, fileOrBuffers, adminId = null, logoBuffer = null) {
    let existing = await SiteSettingRepository.getFirst();
    if (!existing) {
      existing = await SiteSettingRepository.create(DEFAULT_SETTINGS);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const payload = {
      ...updateData,
      updated_by: adminId || existing.updated_by,
    };
    if (payload.adoption_whatsapp_number === '') {
      payload.adoption_whatsapp_number = null;
    }
    if (payload.logo_url === '') {
      payload.logo_url = null;
    }
    if (payload.cat_area_htm_note === '') {
      payload.cat_area_htm_note = null;
    }
    const effectiveHtm =
      payload.cat_area_htm !== undefined ? payload.cat_area_htm : existing.cat_area_htm;
    const effectivePromo =
      payload.cat_area_htm_promo !== undefined
        ? payload.cat_area_htm_promo
        : existing.cat_area_htm_promo;
    if (
      effectiveHtm !== null &&
      effectiveHtm !== undefined &&
      effectivePromo !== null &&
      effectivePromo !== undefined &&
      Number(effectivePromo) > Number(effectiveHtm)
    ) {
      throw new AppError(
        'cat_area_htm_promo cannot be greater than cat_area_htm',
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }
    const oldImagesToDelete = [];

    if (buffers.length > 0) {
      const uploaded = await Promise.all(
        buffers.map((buf) =>
          uploadImageBuffer(buf, {
            folder: 'cat-cafe/site-settings',
            transformation: [{ width: 1920, height: 1080, crop: 'limit' }, { quality: 'auto' }],
          })
        )
      );
      payload.hero_image_urls = JSON.stringify(uploaded.map((u) => u.url));
      if (Array.isArray(existing.hero_image_urls)) {
        oldImagesToDelete.push(...existing.hero_image_urls);
      }
    } else if (Array.isArray(updateData.hero_image_urls)) {
      payload.hero_image_urls = JSON.stringify(updateData.hero_image_urls);
    }

    if (Buffer.isBuffer(logoBuffer)) {
      const uploadedLogo = await uploadSiteLogo(logoBuffer);
      payload.logo_url = uploadedLogo.url;
      if (existing.logo_url) {
        oldImagesToDelete.push(existing.logo_url);
      }
    }

    const updated = await SiteSettingRepository.update(existing.id, payload);

    for (const oldUrl of oldImagesToDelete) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache();

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'site_settings',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return updated;
  }

  /**
   * Update only hero_image_urls list via Cloudinary
   */
  static async updateHeroImages(fileOrBuffers, adminId = null) {
    let existing = await SiteSettingRepository.getFirst();
    if (!existing) {
      existing = await SiteSettingRepository.create(DEFAULT_SETTINGS);
    }

    const buffers = normalizeBuffers(fileOrBuffers);
    const oldImages = Array.isArray(existing.hero_image_urls) ? existing.hero_image_urls : [];

    const uploaded = await Promise.all(
      buffers.map((buf) =>
        uploadImageBuffer(buf, {
          folder: 'cat-cafe/site-settings',
          transformation: [{ width: 1920, height: 1080, crop: 'limit' }, { quality: 'auto' }],
        })
      )
    );
    const newUrls = uploaded.map((u) => u.url);

    const updated = await SiteSettingRepository.update(existing.id, {
      hero_image_urls: JSON.stringify(newUrls),
      updated_by: adminId || existing.updated_by,
    });

    for (const oldUrl of oldImages) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache();

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'site_settings',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return updated;
  }

  /**
   * Upload and replace only site_settings.logo_url via Cloudinary
   */
  static async updateLogo(logoBuffer, adminId = null) {
    let existing = await SiteSettingRepository.getFirst();
    if (!existing) {
      existing = await SiteSettingRepository.create(DEFAULT_SETTINGS);
    }

    const uploadedLogo = await uploadSiteLogo(logoBuffer);
    const updated = await SiteSettingRepository.update(existing.id, {
      logo_url: uploadedLogo.url,
      updated_by: adminId || existing.updated_by,
    });

    if (existing.logo_url) {
      await deleteImageByUrl(existing.logo_url);
    }

    await this.invalidateCache();

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'site_settings',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return updated;
  }

  static async invalidateCache() {
    try {
      if (redis.status === 'ready') {
        await redis.del(CACHE_KEY);
      }
    } catch (err) {
      logger.warn(`Redis del site settings error: ${err.message}`);
    }
  }
}
