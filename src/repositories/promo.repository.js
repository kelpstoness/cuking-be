import { db } from '../config/database.js';

export class PromoRepository {
  static get tableName() {
    return 'promos';
  }

  static get defaultSelect() {
    return [
      'id',
      'title',
      'description',
      'image_urls',
      'start_date',
      'end_date',
      'is_active',
      'created_at',
      'updated_at',
    ];
  }

  /**
   * Find all promos with pagination and optional filters
   */
  static async findAll({ limit = 10, offset = 0, isActive, activeNow, search } = {}) {
    const applyFilters = (query) => {
      if (typeof isActive === 'boolean') {
        query.where({ is_active: isActive });
      }
      if (activeNow === true) {
        const today = new Date().toISOString().slice(0, 10);
        query
          .where({ is_active: true })
          .andWhere('start_date', '<=', today)
          .andWhere('end_date', '>=', today);
      }
      if (search && search.trim()) {
        query.where((qb) => {
          qb.whereILike('title', `%${search.trim()}%`).orWhereILike(
            'description',
            `%${search.trim()}%`
          );
        });
      }
    };

    const listQuery = db(this.tableName)
      .select(this.defaultSelect)
      .modify(applyFilters)
      .orderBy('start_date', 'desc')
      .limit(limit)
      .offset(offset);

    const countQuery = db(this.tableName).count('id as count').modify(applyFilters).first();

    const [promos, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      promos,
      total: Number(totalCount?.count || 0),
    };
  }

  /**
   * Find promo by ID
   */
  static async findById(id) {
    return db(this.tableName).select(this.defaultSelect).where({ id }).first();
  }

  /**
   * Create new promo
   */
  static async create(payload) {
    const [promo] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return promo;
  }

  /**
   * Update promo by ID
   */
  static async update(id, payload) {
    const [updatedPromo] = await db(this.tableName)
      .where({ id })
      .update({
        ...payload,
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return updatedPromo;
  }

  /**
   * Bulk insert promos
   */
  static async bulkCreate(payloads) {
    if (!payloads || payloads.length === 0) return [];
    const now = db.fn.now();
    const rows = payloads.map((p) => ({
      ...p,
      created_at: now,
      updated_at: now,
    }));

    return db(this.tableName).insert(rows).returning(this.defaultSelect);
  }

  /**
   * Delete promo by ID
   */
  static async delete(id) {
    return db(this.tableName).where({ id }).del();
  }
}
