import { db } from '../config/database.js';

export class UserRepository {
  static get tableName() {
    return 'users';
  }

  static get defaultSelect() {
    return [
      'id',
      'full_name',
      'email',
      'role',
      'whatsapp_number',
      'city_or_address',
      'avatar_url',
      'google_email',
      'is_email_verified',
      'is_simulated',
      'created_at',
      'updated_at',
      db.raw('password_hash IS NOT NULL AS has_password'),
      db.raw('google_id IS NOT NULL AS is_google_linked'),
    ];
  }

  /**
   * Find all users with pagination
   * @param {number} limit
   * @param {number} offset
   */
  static async findAll({ limit = 10, offset = 0 } = {}) {
    const [users, totalCount] = await Promise.all([
      db(this.tableName)
        .select(this.defaultSelect)
        .orderBy('created_at', 'desc')
        .limit(limit)
        .offset(offset),
      db(this.tableName).count('id as count').first(),
    ]);

    return {
      users,
      total: Number(totalCount?.count || 0),
    };
  }

  /**
   * Find user by ID (excludes password_hash)
   * @param {string} id - UUID
   */
  static async findById(id) {
    return db(this.tableName)
      .select(this.defaultSelect)
      .where({ id })
      .first();
  }

  /**
   * Find user by Email (excludes password_hash)
   * @param {string} email
   */
  static async findByEmail(email) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    return db(this.tableName)
      .select(this.defaultSelect)
      .whereRaw('LOWER(email) = ?', [normalizedEmail])
      .first();
  }

  /**
   * Find user by Google ID (internal use for OAuth login/linking)
   * @param {string} googleId
   */
  static async findByGoogleId(googleId) {
    return db(this.tableName)
      .select([...this.defaultSelect, 'google_id'])
      .where({ google_id: googleId })
      .first();
  }

  /**
   * Find user by Email including password_hash (internal use for authentication)
   * @param {string} email
   */
  static async findByEmailWithPassword(email) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    return db(this.tableName)
      .select([...this.defaultSelect, 'password_hash', 'google_id'])
      .whereRaw('LOWER(email) = ?', [normalizedEmail])
      .first();
  }

  /**
   * Find user by ID including password_hash (internal use for password change)
   * @param {string} id
   */
  static async findByIdWithPassword(id) {
    return db(this.tableName)
      .select([...this.defaultSelect, 'password_hash', 'google_id'])
      .where({ id })
      .first();
  }

  /**
   * Create new user
   * @param {object} payload
   */
  static async create(payload) {
    const [user] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return user;
  }

  /**
   * Update user by ID
   * @param {string} id
   * @param {object} payload
   */
  static async update(id, payload) {
    const [updatedUser] = await db(this.tableName)
      .where({ id })
      .update({
        ...payload,
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return updatedUser;
  }

  /**
   * Update password hash
   * @param {string} id
   * @param {string} password_hash
   */
  static async updatePassword(id, password_hash) {
    return db(this.tableName)
      .where({ id })
      .update({
        password_hash,
        updated_at: db.fn.now(),
      });
  }

  /**
   * Delete user by ID
   * @param {string} id
   */
  static async delete(id) {
    return db(this.tableName).where({ id }).del();
  }
}
