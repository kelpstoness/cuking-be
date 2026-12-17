import { db } from '../config/database.js';

export class ModelReviewRepository {
  static get tableName() {
    return 'recommendation_reviews';
  }

  static get defaultSelect() {
    return [
      'id',
      'user_id',
      'preference_id',
      'reviewer_name',
      'rating',
      'comment',
      'sentiment_label',
      'sentiment_confidence',
      'sentiment_score',
      'sentiment_score_0_100',
      'needs_review',
      'model_version',
      'analysis_source',
      'created_at',
    ];
  }

  static async findAll({
    limit = 10,
    offset = 0,
    userId,
    preferenceId,
    rating,
    sentimentLabel,
    needsReview,
    search,
  } = {}) {
    const applyFilters = (query) => {
      if (userId) {
        query.where({ user_id: userId });
      }
      if (preferenceId) {
        query.where({ preference_id: preferenceId });
      }
      if (rating) {
        query.where({ rating });
      }
      if (sentimentLabel && sentimentLabel.trim()) {
        query.where({ sentiment_label: sentimentLabel.trim() });
      }
      if (needsReview !== undefined) {
        query.where({ needs_review: Boolean(needsReview) });
      }
      if (search && search.trim()) {
        query.where((qb) => {
          qb.whereILike('reviewer_name', `%${search.trim()}%`).orWhereILike(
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

    const [reviews, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      reviews,
      total: Number(totalCount?.count || 0),
    };
  }

  static async getSummary() {
    return db(this.tableName)
      .select(
        db.raw('COUNT(*)::int as total_reviews'),
        db.raw('COALESCE(ROUND(AVG(rating)::numeric, 2), 0)::float as average_rating'),
        db.raw(
          'COALESCE(ROUND(AVG(sentiment_score_0_100)::numeric, 2), 0)::float as average_sentiment_score_0_100'
        ),
        db.raw("COUNT(*) FILTER (WHERE sentiment_label = 'Positif')::int as positive_count"),
        db.raw("COUNT(*) FILTER (WHERE sentiment_label = 'Netral')::int as neutral_count"),
        db.raw("COUNT(*) FILTER (WHERE sentiment_label = 'Negatif')::int as negative_count"),
        db.raw('COUNT(*) FILTER (WHERE needs_review = true)::int as needs_review_count')
      )
      .first();
  }

  static async findById(id) {
    return db(this.tableName).select(this.defaultSelect).where({ id }).first();
  }

  static async findByUserAndPreference(userId, preferenceId) {
    return db(this.tableName)
      .select(this.defaultSelect)
      .where({ user_id: userId, preference_id: preferenceId })
      .first();
  }

  static async create(payload) {
    const [review] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return review;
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
