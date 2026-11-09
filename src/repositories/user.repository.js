import { db } from '../config/database.js';

export class UserRepository {
  static get tableName() {
    return 'users';
  }

  static get defaultSelect() {
    return ['id', 'name', 'email', 'role', 'bio', 'created_at', 'updated_at'];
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
   * Find user by ID (excludes password)
   * @param {number} id
   */
  static async findById(id) {
    return db(this.tableName)
      .select(this.defaultSelect)
      .where({ id })
      .first();
  }

  /**
   * Find user by Email (excludes password)
   * @param {string} email
   */
  static async findByEmail(email) {
    return db(this.tableName)
      .select(this.defaultSelect)
      .where({ email })
      .first();
  }

  /**
   * Find user by Email including password (internal use for authentication)
   * @param {string} email
   */
  static async findByEmailWithPassword(email) {
    return db(this.tableName)
      .select([...this.defaultSelect, 'password'])
      .where({ email })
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
   * @param {number} id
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
   * Delete user by ID
   * @param {number} id
   */
  static async delete(id) {
    return db(this.tableName).where({ id }).del();
  }
}
