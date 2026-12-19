import { db } from '../config/database.js';

export class ShelterRepository {
  static get tableName() {
    return 'shelters';
  }

  static get defaultSelect() {
    return [
      'id',
      'name',
      'story',
      'photo_url',
      'photo_urls',
      'contact_info',
      'address',
      'google_maps_url',
      'donation_accounts',
      'is_active',
      'created_at',
      'updated_at',
    ];
  }

  /**
   * Find all shelters with pagination and optional filters
   * @param {object} options
   * @param {number} [options.limit=10]
   * @param {number} [options.offset=0]
   * @param {boolean} [options.isActive]
   * @param {string} [options.search]
   */
  static async findAll({ limit = 10, offset = 0, isActive, search } = {}) {
    const applyFilters = (query) => {
      if (typeof isActive === 'boolean') {
        query.where({ is_active: isActive });
      }
      if (search && search.trim()) {
        query.whereILike('name', `%${search.trim()}%`);
      }
    };

    const listQuery = db(this.tableName)
      .select(this.defaultSelect)
      .modify(applyFilters)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset);

    const countQuery = db(this.tableName)
      .count('id as count')
      .modify(applyFilters)
      .first();

    const [shelters, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      shelters,
      total: Number(totalCount?.count || 0),
    };
  }

  /**
   * Find shelter by ID
   * @param {string} id - UUID
   */
  static async findById(id) {
    return db(this.tableName)
      .select(this.defaultSelect)
      .where({ id })
      .first();
  }

  /**
   * Create new shelter
   * @param {object} payload
   */
  static async create(payload) {
    const [shelter] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return shelter;
  }

  /**
   * Update shelter by ID
   * @param {string} id - UUID
   * @param {object} payload
   */
  static async update(id, payload) {
    const [updatedShelter] = await db(this.tableName)
      .where({ id })
      .update({
        ...payload,
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return updatedShelter;
  }

  /**
   * Bulk insert shelters
   * @param {object[]} payloads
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
   * Delete shelter by ID
   * @param {string} id - UUID
   */
  static async delete(id) {
    return db(this.tableName).where({ id }).del();
  }
}
