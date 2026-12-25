import { SiteSettingRepository } from '../repositories/siteSetting.repository.js';
import { MenuRepository } from '../repositories/menu.repository.js';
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
  cat_area_htm_promos: JSON.stringify([]),
  cat_area_rules: JSON.stringify([]),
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

const findMenuVariant = (menu, variantLabel) => {
  if (!variantLabel || !Array.isArray(menu?.variants)) return null;
  const target = String(variantLabel).trim().toLowerCase();
  return (
    menu.variants.find((v) => String(v?.label || '').trim().toLowerCase() === target) || null
  );
};

export function enrichCatAreaHtmPromos(promos, catAreaHtm, menuMap = new Map()) {
  if (!Array.isArray(promos)) return [];
  const hasNormalHtm = catAreaHtm !== null && catAreaHtm !== undefined;

  return promos.map((p) => {
    const htmQuantity = Number.isInteger(p.htm_quantity) && p.htm_quantity >= 1 ? p.htm_quantity : 1;
    const rawItems = Array.isArray(p.items) ? p.items : [];
    const enrichedItems = rawItems.map((item) => {
      const menu = menuMap.get(item.menu_id);
      const quantity = Number(item.quantity) || 1;
      const requestedVariant = item.variant_label ? String(item.variant_label).trim() : null;
      const matchedVariant = requestedVariant ? findMenuVariant(menu, requestedVariant) : null;
      const unitPrice = !menu
        ? null
        : requestedVariant
          ? matchedVariant
            ? Number(matchedVariant.price)
            : null
          : Number(menu.price);
      const subtotal = unitPrice !== null ? unitPrice * quantity : null;
      const isAvailable = menu
        ? Boolean(menu.is_available) && (!requestedVariant || Boolean(matchedVariant))
        : false;
      return {
        menu_id: item.menu_id,
        variant_label: matchedVariant ? matchedVariant.label : requestedVariant,
        quantity,
        name: menu ? menu.name : null,
        category: menu ? menu.category : null,
        unit_price: unitPrice,
        subtotal,
        is_available: isAvailable,
        image_url:
          menu && Array.isArray(menu.image_urls) && menu.image_urls[0] ? menu.image_urls[0] : null,
      };
    });

    const itemsTotal = enrichedItems.reduce((sum, item) => sum + (item.subtotal || 0), 0);
    const htmTotal = hasNormalHtm ? Number(catAreaHtm) * htmQuantity : null;
    const normalPrice = hasNormalHtm ? htmTotal + itemsTotal : null;
    const explicitPrice = p.price !== null && p.price !== undefined ? Number(p.price) : null;
    const effectivePrice = explicitPrice !== null ? explicitPrice : normalPrice;
    const savings =
      normalPrice !== null && effectivePrice !== null && normalPrice > effectivePrice
        ? normalPrice - effectivePrice
        : 0;

    return {
      title: p.title,
      htm_quantity: htmQuantity,
      price: effectivePrice,
      htm_total: htmTotal,
      items_total: itemsTotal,
      normal_price: normalPrice,
      savings,
      note: p.note ?? null,
      items: enrichedItems,
    };
  });
}

export class SiteSettingService {
  static collectPromoMenuIds(promos) {
    if (!Array.isArray(promos)) return [];
    const ids = new Set();
    for (const promo of promos) {
      if (!Array.isArray(promo?.items)) continue;
      for (const item of promo.items) {
        if (item?.menu_id) ids.add(item.menu_id);
      }
    }
    return [...ids];
  }

  static async enrichSettings(settings, preloadedMenus = null) {
    if (!settings || !Array.isArray(settings.cat_area_htm_promos)) return settings;
    const menuIds = this.collectPromoMenuIds(settings.cat_area_htm_promos);
    const menuMap = new Map();

    if (preloadedMenus !== null) {
      for (const menu of preloadedMenus) {
        if (menu?.id) menuMap.set(menu.id, menu);
      }
    } else if (menuIds.length > 0) {
      const menus = (await MenuRepository.findByIds(menuIds)) || [];
      for (const menu of menus) {
        if (menu?.id) menuMap.set(menu.id, menu);
      }
    }

    return {
      ...settings,
      cat_area_htm_promos: enrichCatAreaHtmPromos(
        settings.cat_area_htm_promos,
        settings.cat_area_htm,
        menuMap
      ),
    };
  }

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
    settings = await this.enrichSettings(settings);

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

    let preloadedMenus = null;
    if (Array.isArray(updateData.cat_area_htm_promos)) {
      const effectiveHtm =
        payload.cat_area_htm !== undefined ? payload.cat_area_htm : existing.cat_area_htm;
      const missingPrice = updateData.cat_area_htm_promos.some(
        (p) => p.price === null || p.price === undefined
      );
      if (missingPrice && (effectiveHtm === null || effectiveHtm === undefined)) {
        throw new AppError(
          'Promo price is required when cat_area_htm is not set',
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }

      const menuIds = this.collectPromoMenuIds(updateData.cat_area_htm_promos);
      if (menuIds.length > 0) {
        preloadedMenus = (await MenuRepository.findByIds(menuIds)) || [];
        const foundIds = new Set(preloadedMenus.map((m) => m.id));
        const missingIds = menuIds.filter((id) => !foundIds.has(id));
        if (missingIds.length > 0) {
          throw new AppError(
            `Linked menu item(s) not found: ${missingIds.join(', ')}`,
            HttpStatus.UNPROCESSABLE_ENTITY
          );
        }

        const menuById = new Map(preloadedMenus.map((m) => [m.id, m]));
        for (const promo of updateData.cat_area_htm_promos) {
          for (const item of promo.items || []) {
            if (!item.variant_label) continue;
            const menu = menuById.get(item.menu_id);
            const matchedVariant = findMenuVariant(menu, item.variant_label);
            if (!matchedVariant) {
              throw new AppError(
                `Variant "${item.variant_label}" not found for menu "${menu.name}"`,
                HttpStatus.UNPROCESSABLE_ENTITY
              );
            }
            item.variant_label = matchedVariant.label;
          }
        }
      }

      payload.cat_area_htm_promos = JSON.stringify(updateData.cat_area_htm_promos);
    }
    if (Array.isArray(updateData.cat_area_rules)) {
      payload.cat_area_rules = JSON.stringify(updateData.cat_area_rules);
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
    const enriched = await this.enrichSettings(updated, preloadedMenus);

    for (const oldUrl of oldImagesToDelete) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache();

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'site_settings',
      knowledgeId: enriched.id,
      updatedAt: enriched.updated_at,
    });

    return enriched;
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
    const enriched = await this.enrichSettings(updated);

    for (const oldUrl of oldImages) {
      await deleteImageByUrl(oldUrl);
    }

    await this.invalidateCache();

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'site_settings',
      knowledgeId: enriched.id,
      updatedAt: enriched.updated_at,
    });

    return enriched;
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
    const enriched = await this.enrichSettings(updated);

    if (existing.logo_url) {
      await deleteImageByUrl(existing.logo_url);
    }

    await this.invalidateCache();

    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'site_settings',
      knowledgeId: enriched.id,
      updatedAt: enriched.updated_at,
    });

    return enriched;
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
