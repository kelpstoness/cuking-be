import { db } from '../config/database.js';

export class RagRepository {
  static get tableName() {
    return 'chatbot_knowledge';
  }

  static get defaultSelect() {
    return [
      'id',
      'title',
      'category',
      'content',
      'tags',
      'source_type',
      'source_filename',
      'is_active',
      'created_by',
      'updated_by',
      'created_at',
      'updated_at',
    ];
  }

  /**
   * Find paginated chatbot knowledge records with optional filters
   */
  static async findAll({ limit = 10, offset = 0, category, isActive, search } = {}) {
    const applyFilters = (query) => {
      if (category && category.trim()) {
        query.whereILike('category', category.trim());
      }
      if (typeof isActive === 'boolean') {
        query.where({ is_active: isActive });
      }
      if (search && search.trim()) {
        query.where((qb) => {
          qb.whereILike('title', `%${search.trim()}%`).orWhereILike(
            'content',
            `%${search.trim()}%`
          );
        });
      }
    };

    const listQuery = db(this.tableName)
      .select(this.defaultSelect)
      .modify(applyFilters)
      .orderBy('updated_at', 'desc')
      .limit(limit)
      .offset(offset);

    const countQuery = db(this.tableName).count('id as count').modify(applyFilters).first();

    const [items, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      items,
      total: Number(totalCount?.count || 0),
    };
  }

  static async findById(id) {
    return db(this.tableName).select(this.defaultSelect).where({ id }).first();
  }

  static async create(payload) {
    const [created] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return created;
  }

  static async update(id, payload) {
    const [updated] = await db(this.tableName)
      .where({ id })
      .update({
        ...payload,
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return updated;
  }

  static async delete(id) {
    return db(this.tableName).where({ id }).del();
  }

  /**
   * Fetch raw active records from requested RAG sources
   * @param {object} options
   * @param {string[]} options.sources
   * @param {string} [options.updatedAfter] - ISO timestamp
   */
  static async getRagSourcesData({ sources, updatedAfter } = {}) {
    const requested = new Set(sources || []);
    const result = {
      siteSettings: [],
      knowledge: [],
      menus: [],
      promos: [],
      shelters: [],
      articles: [],
      faqs: [],
      cats: [],
    };

    const applyUpdatedAfter = (query, col = 'updated_at') => {
      if (updatedAfter) {
        query.where(col, '>=', updatedAfter);
      }
    };

    const tasks = [];

    if (requested.has('site_settings') || requested.has('settings')) {
      tasks.push(
        db('site_settings')
          .select(
            'id',
            'cafe_name',
            'tagline',
            'address',
            'google_maps_url',
            'opening_hours',
            'whatsapp_number',
            'adoption_whatsapp_number',
            'email_contact',
            'instagram_handle',
            'cat_area_htm',
            'cat_area_htm_promos',
            'cat_area_htm_note',
            'cat_area_max_guests',
            'cat_area_rules',
            'chatbot_knowledge_base',
            'updated_at'
          )
          .modify((q) => applyUpdatedAfter(q, 'updated_at'))
          .then((rows) => {
            result.siteSettings = rows;
          })
      );
    }

    if (requested.has('chatbot_knowledge') || requested.has('knowledge')) {
      tasks.push(
        db('chatbot_knowledge')
          .select(this.defaultSelect)
          .where({ is_active: true })
          .modify((q) => applyUpdatedAfter(q, 'updated_at'))
          .orderBy('updated_at', 'desc')
          .then((rows) => {
            result.knowledge = rows;
          })
      );
    }

    if (requested.has('menus')) {
      tasks.push(
        db('menus')
          .select(
            'id',
            'name',
            'category',
            'description',
            'price',
            'variants',
            'is_available',
            'is_best_seller',
            'updated_at'
          )
          .modify((q) => applyUpdatedAfter(q, 'updated_at'))
          .orderBy('category', 'asc')
          .then((rows) => {
            result.menus = rows;
          })
      );
    }

    if (requested.has('promos')) {
      tasks.push(
        db('promos')
          .select('id', 'title', 'description', 'start_date', 'end_date', 'is_active', 'updated_at')
          .where({ is_active: true })
          .modify((q) => applyUpdatedAfter(q, 'updated_at'))
          .orderBy('start_date', 'desc')
          .then((rows) => {
            result.promos = rows;
          })
      );
    }

    if (requested.has('shelters')) {
      tasks.push(
        db('shelters')
          .select(
            'id',
            'name',
            'story',
            'contact_info',
            'address',
            'google_maps_url',
            'donation_accounts',
            'is_active',
            'updated_at'
          )
          .where({ is_active: true })
          .modify((q) => applyUpdatedAfter(q, 'updated_at'))
          .orderBy('name', 'asc')
          .then((rows) => {
            result.shelters = rows;
          })
      );
    }

    if (requested.has('articles')) {
      tasks.push(
        db('articles')
          .select('id', 'title', 'slug', 'category', 'excerpt', 'content', 'published_at', 'updated_at')
          .where({ status: 'Published' })
          .modify((q) => applyUpdatedAfter(q, 'updated_at'))
          .orderBy('published_at', 'desc')
          .then((rows) => {
            result.articles = rows;
          })
      );
    }

    if (requested.has('faqs') || requested.has('faq')) {
      tasks.push(
        db('faqs')
          .select('id', 'question', 'answer', 'category', 'display_order', 'updated_at')
          .where({ is_active: true })
          .modify((q) => applyUpdatedAfter(q, 'updated_at'))
          .orderBy('display_order', 'asc')
          .orderBy('created_at', 'asc')
          .then((rows) => {
            result.faqs = rows;
          })
      );
    }

    if (requested.has('cats') || requested.has('cat')) {
      tasks.push(
        db('cats')
          .leftJoin('shelters', 'cats.shelter_id', 'shelters.id')
          .select(
            'cats.id',
            'cats.cat_code',
            'cats.name',
            'cats.birth_year',
            'cats.age_category',
            'cats.gender',
            'cats.weight_kg',
            'cats.story',
            'cats.care_needs',
            'cats.status',
            'cats.req_housing',
            'cats.req_care_area',
            'cats.compatible_with_cats',
            'cats.requires_cat_companion',
            'cats.compatible_with_kids',
            'cats.req_experience',
            'cats.friendliness_score',
            'cats.energy_level',
            'cats.needs_regular_play',
            'cats.is_in_cafe',
            'cats.updated_at',
            'shelters.name as shelter_name'
          )
          .whereNull('cats.deceased_date')
          .modify((q) => applyUpdatedAfter(q, 'cats.updated_at'))
          .orderBy('cats.cat_code', 'asc')
          .then((rows) => {
            result.cats = rows;
          })
      );
    }

    await Promise.all(tasks);
    return result;
  }
}
