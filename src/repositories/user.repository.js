import { db } from '../config/database.js';

export class UserRepository {
  static get tableName() {
    return 'users';
  }

  /**
   * Find all users with pagination
   * @param {number} limit
   * @param {number} offset
   */
  static async findAll({ limit = 10, offset = 0 } = {}) {
    const [users, totalCount] = await Promise.all([
      db(this.tableName)
        .select('id', 'name', 'email', 'bio', 'created_at', 'updated_at')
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
   * Find user by ID
   * @param {number} id
   */
  static async findById(id) {
    return db(this.tableName)
      .select('id', 'name', 'email', 'bio', 'created_at', 'updated_at')
      .where({ id })
      .first();
  }

  /**
   * Find user by Email
   * @param {string} email
   */
  static async findByEmail(email) {
    return db(this.tableName).where({ email }).first();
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
      .returning(['id', 'name', 'email', 'bio', 'created_at', 'updated_at']);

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
      .returning(['id', 'name', 'email', 'bio', 'created_at', 'updated_at']);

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

