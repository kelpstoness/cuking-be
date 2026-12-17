import { db } from '../config/database.js';

export class FaqRepository {
  static get tableName() {
    return 'faqs';
  }

  static get defaultSelect() {
    return [
      'id',
      'question',
      'answer',
      'category',
      'display_order',
      'is_active',
      'created_at',
      'updated_at',
    ];
  }

  static async findAll({ limit = 20, offset = 0, category, isActive, search } = {}) {
    const applyFilters = (query) => {
      if (category && category.trim()) {
        query.where({ category: category.trim() });
      }
      if (typeof isActive === 'boolean') {
        query.where({ is_active: isActive });
      }
      if (search && search.trim()) {
        query.where((qb) => {
          qb.whereILike('question', `%${search.trim()}%`).orWhereILike(
            'answer',
            `%${search.trim()}%`
          );
        });
      }
    };

    const listQuery = db(this.tableName)
      .select(this.defaultSelect)
      .modify(applyFilters)
      .orderBy('display_order', 'asc')
      .orderBy('created_at', 'asc')
      .limit(limit)
      .offset(offset);

    const countQuery = db(this.tableName).count('id as count').modify(applyFilters).first();

    const [faqs, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      faqs,
      total: Number(totalCount?.count || 0),
    };
  }

  static async findById(id) {
    return db(this.tableName).select(this.defaultSelect).where({ id }).first();
  }

  static async create(payload) {
    const [faq] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return faq;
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
}
