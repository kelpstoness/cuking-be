import { db } from '../config/database.js';

export class FeedbackRepository {
  static get tableName() {
    return 'feedbacks';
  }

  static get defaultSelect() {
    return [
      'id',
      'user_id',
      'customer_name',
      'rating',
      'comment',
      'sentiment_label',
      'sentiment_confidence',
      'is_wa_notified',
      'is_simulated',
      'created_at',
    ];
  }

  static async findAll({ limit = 10, offset = 0, rating, sentimentLabel, search } = {}) {
    const applyFilters = (query) => {
      if (rating) {
        query.where({ rating });
      }
      if (sentimentLabel && sentimentLabel.trim()) {
        query.where({ sentiment_label: sentimentLabel.trim() });
      }
      if (search && search.trim()) {
        query.where((qb) => {
          qb.whereILike('customer_name', `%${search.trim()}%`).orWhereILike(
            'comment',
            `%${search.trim()}%`
          );
        });
      }
    };

    const listQuery = db(this.tableName)
      .select(this.defaultSelect)
      .modify(applyFilters)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset);

    const countQuery = db(this.tableName).count('id as count').modify(applyFilters).first();

    const [feedbacks, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      feedbacks,
      total: Number(totalCount?.count || 0),
    };
  }

  static async getSummary() {
    const stats = await db(this.tableName)
      .select(
        db.raw('COUNT(*)::int as total_reviews'),
        db.raw('COALESCE(ROUND(AVG(rating)::numeric, 2), 0)::float as average_rating'),
        db.raw("COUNT(*) FILTER (WHERE sentiment_label = 'Positif')::int as positive_count"),
        db.raw("COUNT(*) FILTER (WHERE sentiment_label = 'Netral')::int as neutral_count"),
        db.raw("COUNT(*) FILTER (WHERE sentiment_label = 'Negatif')::int as negative_count")
      )
      .first();

    return stats;
  }

  static async findById(id) {
    return db(this.tableName).select(this.defaultSelect).where({ id }).first();
  }

  static async create(payload) {
    const [feedback] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return feedback;
  }

  static async update(id, payload) {
    const [updated] = await db(this.tableName)
      .where({ id })
      .update(payload)
      .returning(this.defaultSelect);

    return updated;
  }

  static async delete(id) {
    return db(this.tableName).where({ id }).del();
  }
}
