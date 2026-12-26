import crypto from 'crypto';
import { RagRepository } from '../repositories/rag.repository.js';
import { MenuRepository } from '../repositories/menu.repository.js';
import { enrichCatAreaHtmPromos, SiteSettingService } from './siteSetting.service.js';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';

const CACHE_KEY_PREFIX = 'rag:knowledge:';
const CACHE_TTL = 300; // 5 minutes
const RAG_WEBHOOK_TIMEOUT_MS = 15000;

export const ALL_RAG_SOURCES = [
  'site_settings',
  'chatbot_knowledge',
  'menus',
  'promos',
  'shelters',
  'articles',
  'faqs',
  'cats',
];

const SOURCE_ALIASES = {
  settings: 'site_settings',
  site_settings: 'site_settings',
  knowledge: 'chatbot_knowledge',
  chatbot_knowledge: 'chatbot_knowledge',
  menus: 'menus',
  promos: 'promos',
  shelters: 'shelters',
  articles: 'articles',
  faq: 'faqs',
  faqs: 'faqs',
  cat: 'cats',
  cats: 'cats',
};

export const stripHtml = (html) => {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const formatRupiah = (amount) => {
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`;
};

export class RagService {
  /**
   * Dispatch RAG knowledge change webhook event to AI Chatbot service
   * Uses `Authorization: Bearer ${CHATBOT_INBOUND_TOKEN}` when configured.
   * Non-fatal: logs warning instead of breaking Admin CRUD if AI server is offline.
   */
  static async dispatchKnowledgeWebhook({
    event,
    knowledgeId,
    source = 'chatbot_knowledge',
    updatedAt,
  }) {
    const payload = {
      event_id: crypto.randomUUID(),
      event,
      source,
      doc_id: `${source}:${knowledgeId}`,
      knowledge_id: knowledgeId,
      updated_at: updatedAt ? new Date(updatedAt).toISOString() : new Date().toISOString(),
    };

    const webhookUrl = env.RAG?.WEBHOOK_URL;
    if (!webhookUrl) {
      logger.info(`[RAG WEBHOOK DEV] Event skipped (RAG_WEBHOOK_URL unset): ${JSON.stringify(payload)}`);
      return { dispatched: false, skipped: true, payload };
    }

    const headers = {
      'Content-Type': 'application/json',
    };

    if (env.RAG?.WEBHOOK_SECRET) {
      headers['x-rag-webhook-secret'] = env.RAG.WEBHOOK_SECRET;
    }

    if (env.RAG?.INBOUND_TOKEN) {
      headers.Authorization = `Bearer ${env.RAG.INBOUND_TOKEN}`;
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(RAG_WEBHOOK_TIMEOUT_MS),
      });

      if (!response.ok) {
        logger.warn(
          `[RAG WEBHOOK] AI service returned ${response.status} for event ${payload.event_id} (${event}, source=${source})`
        );
        return { dispatched: false, status: response.status, payload };
      }

      logger.info(
        `[RAG WEBHOOK] Sent ${event} (source=${source}, event_id=${payload.event_id}) to AI service`
      );
      return { dispatched: true, status: response.status, payload };
    } catch (err) {
      logger.warn(
        `[RAG WEBHOOK] Failed to send ${event} (source=${source}, ${payload.event_id}): ${err.message}`
      );
      return { dispatched: false, error: err.message, payload };
    }
  }

  /**
   * Aggregate clean, chunk-ready RAG documents from all active cafe sources
   */
  static async getRagDocuments({ sources, updatedAfter } = {}) {
    let selectedSources = ALL_RAG_SOURCES;
    if (sources && String(sources).trim()) {
      const parsed = String(sources)
        .split(',')
        .map((s) => SOURCE_ALIASES[s.trim().toLowerCase()])
        .filter(Boolean);

      if (parsed.length === 0) {
        throw new AppError(
          `Invalid sources filter. Allowed values: ${Object.keys(SOURCE_ALIASES).join(', ')}`,
          HttpStatus.BAD_REQUEST
        );
      }
      selectedSources = [...new Set(parsed)];
    }

    const raw = await RagRepository.getRagSourcesData({
      sources: selectedSources,
      updatedAfter,
    });

    const documents = [];

    const menuMap = new Map();
    for (const m of raw.menus || []) {
      if (m?.id) menuMap.set(m.id, m);
    }

    const missingPromoMenuIds = new Set();
    for (const s of raw.siteSettings || []) {
      for (const menuId of SiteSettingService.collectPromoMenuIds(s.cat_area_htm_promos)) {
        if (!menuMap.has(menuId)) {
          missingPromoMenuIds.add(menuId);
        }
      }
    }

    if (missingPromoMenuIds.size > 0) {
      const extraMenus = (await MenuRepository.findByIds([...missingPromoMenuIds])) || [];
      for (const m of extraMenus) {
        if (m?.id) menuMap.set(m.id, m);
      }
    }

    for (const s of raw.siteSettings || []) {
      const enrichedPromos = enrichCatAreaHtmPromos(
        s.cat_area_htm_promos,
        s.cat_area_htm,
        menuMap
      );
      const lines = [
        `Nama Kafe: ${s.cafe_name}.`,
        s.tagline ? `Tagline: ${s.tagline}.` : null,
        `Alamat: ${s.address}.`,
        s.google_maps_url ? `Google Maps: ${s.google_maps_url}.` : null,
        `Jam Operasional: ${s.opening_hours}.`,
        `Nomor WhatsApp Admin: ${s.whatsapp_number}.`,
        s.adoption_whatsapp_number
          ? `Nomor WhatsApp Tim Adopsi: ${s.adoption_whatsapp_number}.`
          : null,
        s.email_contact ? `Email: ${s.email_contact}.` : null,
        s.instagram_handle ? `Instagram: ${s.instagram_handle}.` : null,
        s.cat_area_htm !== null && s.cat_area_htm !== undefined
          ? `HTM Cat Area Normal: ${formatRupiah(s.cat_area_htm)}.`
          : null,
        enrichedPromos.length > 0
          ? `Paket Promo HTM Cat Area: ${enrichedPromos
              .map((p) => {
                const details = [];
                if (p.normal_price_max !== null && p.savings_max > 0) {
                  if (p.normal_price_min === p.normal_price_max) {
                    details.push(`harga normal ${formatRupiah(p.normal_price_min)}`);
                  } else {
                    details.push(
                      `harga normal ${formatRupiah(p.normal_price_min)} - ${formatRupiah(p.normal_price_max)}`
                    );
                  }
                }
                const bundleParts = [`${p.htm_quantity} HTM`];
                const itemLabels = p.items
                  .filter((item) => item.name)
                  .map((item) =>
                    item.variant_label
                      ? `${item.quantity}x ${item.name} (${item.variant_label})`
                      : `${item.quantity}x ${item.name}`
                  );
                if (itemLabels.length > 0) {
                  bundleParts.push(itemLabels.join(', '));
                }
                for (const group of p.choice_groups || []) {
                  const optionLabels = (group.options || [])
                    .filter((opt) => opt.name)
                    .map((opt) =>
                      opt.variant_label ? `${opt.name} (${opt.variant_label})` : opt.name
                    );
                  if (optionLabels.length > 0) {
                    bundleParts.push(
                      `Pilih ${group.pick_count} ${group.label} (${optionLabels.join(', ')})`
                    );
                  }
                }
                const bundleText = bundleParts.join(' + ');
                const priceLabel = p.price !== null ? formatRupiah(p.price) : 'Harga belum diatur';
                const summary =
                  details.length > 0
                    ? `${priceLabel}, ${details.join(', ')}; ${bundleText}`
                    : `${priceLabel}; ${bundleText}`;
                const base = `${p.title} (${summary})`;
                return p.note ? `${base} - ${p.note}` : base;
              })
              .join('; ')}.`
          : null,
        s.cat_area_htm_note ? `Catatan HTM Cat Area: ${s.cat_area_htm_note}.` : null,
        s.cat_area_max_guests !== null && s.cat_area_max_guests !== undefined
          ? `Kapasitas Maksimal per Reservasi Cat Area: ${s.cat_area_max_guests} orang.`
          : null,
        Array.isArray(s.cat_area_rules) && s.cat_area_rules.length > 0
          ? `Peraturan Cat Area: ${s.cat_area_rules
              .map((r) => (r.description ? `${r.title} (${r.description})` : r.title))
              .join('; ')}.`
          : null,
        s.chatbot_knowledge_base ? `Informasi Tambahan: ${s.chatbot_knowledge_base}` : null,
      ].filter(Boolean);

      documents.push({
        doc_id: `site_settings:${s.id}`,
        source: 'site_settings',
        title: `Profil & Informasi Operasional ${s.cafe_name}`,
        content: lines.join('\n'),
        metadata: {
          category: 'Profil Kafe',
          updated_at: s.updated_at,
        },
      });
    }

    for (const k of raw.knowledge || []) {
      documents.push({
        doc_id: `chatbot_knowledge:${k.id}`,
        source: 'chatbot_knowledge',
        title: k.title,
        content: k.content,
        metadata: {
          category: k.category,
          tags: Array.isArray(k.tags) ? k.tags : [],
          source_type: k.source_type,
          updated_at: k.updated_at,
        },
      });
    }

    for (const m of raw.menus || []) {
      const availability = m.is_available ? 'Tersedia' : 'Habis';
      const hasVariants = Array.isArray(m.variants) && m.variants.length > 0;
      const priceLine = hasVariants
        ? `Harga: ${m.variants.map((v) => `${v.label} ${formatRupiah(v.price)}`).join(', ')}.`
        : `Harga: ${formatRupiah(m.price)}.`;
      const content = [
        `Nama Menu: ${m.name}.`,
        `Kategori: ${m.category}.`,
        priceLine,
        `Status Ketersediaan: ${availability}.`,
        m.is_best_seller ? 'Menu Best Seller / Favorit Pelanggan: Ya.' : null,
        m.description ? `Deskripsi: ${m.description}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      documents.push({
        doc_id: `menus:${m.id}`,
        source: 'menus',
        title: `Menu Kafe: ${m.name}`,
        content,
        metadata: {
          category: m.category,
          price: m.price,
          variants: hasVariants ? m.variants : [],
          is_available: m.is_available,
          is_best_seller: Boolean(m.is_best_seller),
          updated_at: m.updated_at,
        },
      });
    }

    for (const p of raw.promos || []) {
      const content = [
        `Judul Promo: ${p.title}.`,
        `Periode Berlaku: ${p.start_date} sampai ${p.end_date}.`,
        p.description ? `Detail: ${p.description}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      documents.push({
        doc_id: `promos:${p.id}`,
        source: 'promos',
        title: `Promo Kafe: ${p.title}`,
        content,
        metadata: {
          start_date: p.start_date,
          end_date: p.end_date,
          is_active: p.is_active,
          updated_at: p.updated_at,
        },
      });
    }

    for (const sh of raw.shelters || []) {
      const content = [
        `Nama Mitra Shelter: ${sh.name}.`,
        sh.contact_info ? `Kontak: ${sh.contact_info}.` : null,
        sh.address ? `Alamat: ${sh.address}.` : null,
        sh.google_maps_url ? `Google Maps: ${sh.google_maps_url}.` : null,
        Array.isArray(sh.donation_accounts) && sh.donation_accounts.length > 0
          ? `Rekening Donasi: ${sh.donation_accounts
              .map((acc) => `${acc.bank_name} ${acc.account_number} a.n. ${acc.account_name}`)
              .join('; ')}.`
          : null,
        `Cerita Kerja Sama: ${sh.story}`,
      ]
        .filter(Boolean)
        .join('\n');

      documents.push({
        doc_id: `shelters:${sh.id}`,
        source: 'shelters',
        title: `Mitra Shelter: ${sh.name}`,
        content,
        metadata: {
          contact_info: sh.contact_info,
          is_active: sh.is_active,
          updated_at: sh.updated_at,
        },
      });
    }

    for (const a of raw.articles || []) {
      const cleanBody = stripHtml(a.content);
      const content = [
        `Judul: ${a.title}.`,
        `Kategori: ${a.category}.`,
        a.excerpt ? `Ringkasan: ${a.excerpt}` : null,
        `Isi Artikel: ${cleanBody}`,
      ]
        .filter(Boolean)
        .join('\n');

      documents.push({
        doc_id: `articles:${a.id}`,
        source: 'articles',
        title: `Artikel Edukasi: ${a.title}`,
        content,
        metadata: {
          category: a.category,
          slug: a.slug,
          published_at: a.published_at,
          updated_at: a.updated_at,
        },
      });
    }

    for (const f of raw.faqs || []) {
      documents.push({
        doc_id: `faqs:${f.id}`,
        source: 'faqs',
        title: `FAQ (${f.category}): ${f.question}`,
        content: [
          `Pertanyaan: ${f.question}`,
          `Kategori: ${f.category}.`,
          `Jawaban: ${f.answer}`,
        ].join('\n'),
        metadata: {
          category: f.category,
          display_order: f.display_order,
          updated_at: f.updated_at,
        },
      });
    }

    for (const c of raw.cats || []) {
      const content = [
        `Nama Kucing: ${c.name} (${c.cat_code}).`,
        `Status Adopsi: ${c.status}.`,
        `Berada di Kafe: ${c.is_in_cafe}.`,
        c.shelter_name ? `Asal Mitra Shelter: ${c.shelter_name}.` : null,
        `Jenis Kelamin: ${c.gender}, Usia: ${c.age_category} (Tahun Lahir ${c.birth_year})${
          c.weight_kg !== null && c.weight_kg !== undefined ? `, Berat: ${c.weight_kg} kg` : ''
        }.`,
        `Keramahan: ${c.friendliness_score}/5, Energi: ${c.energy_level}, Perlu Diajak Main Rutin: ${c.needs_regular_play}.`,
        `Cocok dengan Anak: ${c.compatible_with_kids}, Cocok dengan Kucing Lain: ${c.compatible_with_cats}, Butuh Teman Kucing: ${c.requires_cat_companion}.`,
        `Syarat Hunian: ${c.req_housing}, Area Perawatan: ${c.req_care_area}, Pengalaman Adopter: ${c.req_experience}.`,
        c.care_needs ? `Kebutuhan Perawatan: ${c.care_needs}.` : null,
        c.story ? `Cerita / Karakter: ${c.story}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      documents.push({
        doc_id: `cats:${c.id}`,
        source: 'cats',
        title: `Kucing Bilik Kucing: ${c.name} (${c.cat_code})`,
        content,
        metadata: {
          cat_code: c.cat_code,
          status: c.status,
          age_category: c.age_category,
          gender: c.gender,
          is_in_cafe: c.is_in_cafe,
          energy_level: c.energy_level,
          friendliness_score: c.friendliness_score,
          updated_at: c.updated_at,
        },
      });
    }

    return {
      generated_at: new Date().toISOString(),
      sources_included: selectedSources,
      total_documents: documents.length,
      documents,
    };
  }

  /**
   * List paginated chatbot_knowledge entries (Admin)
   */
  static async getKnowledgeList({ page = 1, limit = 10, category, isActive, search } = {}) {
    const offset = (page - 1) * limit;
    const { items, total } = await RagRepository.findAll({
      limit,
      offset,
      category,
      isActive,
      search,
    });

    return {
      items,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single knowledge entry by UUID (with Redis Cache-Aside)
   */
  static async getKnowledgeById(id) {
    const cacheKey = `${CACHE_KEY_PREFIX}${id}`;

    try {
      if (redis.status === 'ready') {
        const cached = await redis.get(cacheKey);
        if (cached) {
          logger.debug(`Cache hit for key: ${cacheKey}`);
          return JSON.parse(cached);
        }
      }
    } catch (err) {
      logger.warn(`Redis get rag knowledge error: ${err.message}`);
    }

    const knowledge = await RagRepository.findById(id);
    if (!knowledge) {
      throw new AppError('Knowledge not found', HttpStatus.NOT_FOUND);
    }

    try {
      if (redis.status === 'ready') {
        await redis.set(cacheKey, JSON.stringify(knowledge), 'EX', CACHE_TTL);
      }
    } catch (err) {
      logger.warn(`Redis set rag knowledge error: ${err.message}`);
    }

    return knowledge;
  }

  /**
   * Create chatbot knowledge (supports JSON body or .txt/.md file upload) & emit webhook event
   */
  static async createKnowledge(data, file = null, adminId = null) {
    let contentText = data.content || '';
    let sourceType = 'manual';
    let sourceFilename = null;

    if (file?.buffer) {
      contentText = file.buffer.toString('utf-8').trim();
      sourceType = 'file_upload';
      sourceFilename = file.originalname || 'knowledge.txt';
    }

    if (!contentText || contentText.length < 5) {
      throw new AppError(
        'Knowledge content is required (provide `content` text or upload a .txt/.md file with at least 5 characters)',
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }

    const created = await RagRepository.create({
      title: data.title,
      category: data.category || 'FAQ & Umum',
      content: contentText,
      tags: JSON.stringify(Array.isArray(data.tags) ? data.tags : []),
      source_type: sourceType,
      source_filename: sourceFilename,
      is_active: data.is_active ?? true,
      created_by: adminId,
      updated_by: adminId,
    });

    const webhook = await this.dispatchKnowledgeWebhook({
      event: 'knowledge.created',
      knowledgeId: created.id,
      updatedAt: created.updated_at,
    });

    return {
      ...created,
      sync_event: webhook.payload,
    };
  }

  /**
   * Update chatbot knowledge by ID & emit webhook event
   */
  static async updateKnowledge(id, updateData, file = null, adminId = null) {
    const existing = await RagRepository.findById(id);
    if (!existing) {
      throw new AppError('Knowledge not found', HttpStatus.NOT_FOUND);
    }

    const payload = {
      ...updateData,
      updated_by: adminId || existing.updated_by,
    };

    if (Array.isArray(updateData.tags)) {
      payload.tags = JSON.stringify(updateData.tags);
    }

    if (file?.buffer) {
      const fileText = file.buffer.toString('utf-8').trim();
      if (fileText.length < 5) {
        throw new AppError(
          'Uploaded knowledge file content must be at least 5 characters',
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }
      payload.content = fileText;
      payload.source_type = 'file_upload';
      payload.source_filename = file.originalname || existing.source_filename;
    }

    const updated = await RagRepository.update(id, payload);
    await this.invalidateCache(id);

    const webhook = await this.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      knowledgeId: updated.id,
      updatedAt: updated.updated_at,
    });

    return {
      ...updated,
      sync_event: webhook.payload,
    };
  }

  /**
   * Delete chatbot knowledge by ID & emit webhook event
   */
  static async deleteKnowledge(id) {
    const existing = await RagRepository.findById(id);
    if (!existing) {
      throw new AppError('Knowledge not found', HttpStatus.NOT_FOUND);
    }

    await RagRepository.delete(id);
    await this.invalidateCache(id);

    const webhook = await this.dispatchKnowledgeWebhook({
      event: 'knowledge.deleted',
      knowledgeId: id,
      updatedAt: new Date().toISOString(),
    });

    return {
      deleted_id: id,
      sync_event: webhook.payload,
    };
  }

  static async invalidateCache(id) {
    try {
      if (redis.status === 'ready') {
        await redis.del(`${CACHE_KEY_PREFIX}${id}`);
      }
    } catch (err) {
      logger.warn(`Redis del rag knowledge error: ${err.message}`);
    }
  }
}
