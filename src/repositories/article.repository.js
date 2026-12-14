import { db } from '../config/database.js';

export class ArticleRepository {
  static get tableName() {
    return 'articles';
  }

  static get defaultSelect() {
    return [
      'id',
      'author_id',
      'title',
      'slug',
      'category',
      'image_urls',
      'excerpt',
      'content',
      'status',
      'meta_title',
      'meta_description',
      'focus_keyword',
      'tags',
      'is_noindex',
      'published_at',
      'created_at',
      'updated_at',
    ];
  }

  /**
   * Find all articles with pagination and optional filters
   */
  static async findAll({ limit = 10, offset = 0, category, status, search, tag } = {}) {
    const applyFilters = (query) => {
      if (category && category.trim()) {
        query.whereILike('category', category.trim());
      }
      if (status && status.trim()) {
        query.where({ status: status.trim() });
      }
      if (tag && tag.trim()) {
        query.whereRaw(
          'EXISTS (SELECT 1 FROM jsonb_array_elements_text(tags) AS t WHERE LOWER(t) = LOWER(?))',
          [tag.trim()]
        );
      }
      if (search && search.trim()) {
        query.where((qb) => {
          qb.whereILike('title', `%${search.trim()}%`)
            .orWhereILike('excerpt', `%${search.trim()}%`)
            .orWhereILike('content', `%${search.trim()}%`)
            .orWhereILike('focus_keyword', `%${search.trim()}%`);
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

    const [articles, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      articles,
      total: Number(totalCount?.count || 0),
    };
  }

  /**
   * Find article by UUID
   */
  static async findById(id) {
    return db(this.tableName).select(this.defaultSelect).where({ id }).first();
  }

  /**
   * Find article by Slug
   */
  static async findBySlug(slug) {
    return db(this.tableName).select(this.defaultSelect).where({ slug }).first();
  }

  /**
   * Create new article
   */
  static async create(payload) {
    const [article] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return article;
  }

  /**
   * Update article by ID
   */
  static async update(id, payload) {
    const [updatedArticle] = await db(this.tableName)
      .where({ id })
      .update({
        ...payload,
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return updatedArticle;
  }

  /**
   * Delete article by ID
   */
  static async delete(id) {
    return db(this.tableName).where({ id }).del();
  }
}
