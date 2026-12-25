import { db } from '../config/database.js';

export class MenuRepository {
  static get tableName() {
    return 'menus';
  }

  static get defaultSelect() {
    return [
      'id',
      'name',
      'category',
      'description',
      'image_urls',
      'price',
      'variants',
      'is_available',
      'is_best_seller',
      'created_at',
      'updated_at',
    ];
  }

  /**
   * Find all menus with pagination and optional filters
   */
  static async findAll({
    limit = 10,
    offset = 0,
    category,
    isAvailable,
    isBestSeller,
    search,
  } = {}) {
    const applyFilters = (query) => {
      if (category && category.trim()) {
        query.whereILike('category', category.trim());
      }
      if (typeof isAvailable === 'boolean') {
        query.where({ is_available: isAvailable });
      }
      if (typeof isBestSeller === 'boolean') {
        query.where({ is_best_seller: isBestSeller });
      }
      if (search && search.trim()) {
        query.where((qb) => {
          qb.whereILike('name', `%${search.trim()}%`).orWhereILike(
            'description',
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

    const [menus, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      menus,
      total: Number(totalCount?.count || 0),
    };
  }

  /**
   * Find menu by ID
   */
  static async findById(id) {
    return db(this.tableName).select(this.defaultSelect).where({ id }).first();
  }

  /**
   * Find multiple menus by IDs
   */
  static async findByIds(ids) {
    if (!Array.isArray(ids) || ids.length === 0) return [];
    return db(this.tableName).select(this.defaultSelect).whereIn('id', ids);
  }

  /**
   * Create new menu
   */
  static async create(payload) {
    const [menu] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return menu;
  }

  /**
   * Update menu by ID
   */
  static async update(id, payload) {
    const [updatedMenu] = await db(this.tableName)
      .where({ id })
      .update({
        ...payload,
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return updatedMenu;
  }

  /**
   * Bulk insert menus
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
   * Delete menu by ID
   */
  static async delete(id) {
    return db(this.tableName).where({ id }).del();
  }
}
