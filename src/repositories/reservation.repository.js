import { db } from '../config/database.js';

export class ReservationRepository {
  static get tableName() {
    return 'reservations';
  }

  static get defaultSelect() {
    return [
      'id',
      'reservation_code',
      'user_id',
      'customer_name',
      'whatsapp_number',
      'customer_email',
      'reservation_date',
      'reservation_time',
      'guest_count',
      'table_area',
      'special_requests',
      'status',
      'table_number',
      'admin_notes',
      'confirmed_by',
      'confirmed_at',
      'created_at',
      'updated_at',
    ];
  }

  /**
   * Find all reservations with pagination & optional filters
   */
  static async findAll({ limit = 10, offset = 0, status, reservationDate, userId, search } = {}) {
    const applyFilters = (query) => {
      if (status && status.trim()) {
        query.where({ status: status.trim() });
      }
      if (reservationDate && reservationDate.trim()) {
        query.where({ reservation_date: reservationDate.trim() });
      }
      if (userId) {
        query.where({ user_id: userId });
      }
      if (search && search.trim()) {
        query.where((qb) => {
          qb.whereILike('customer_name', `%${search.trim()}%`)
            .orWhereILike('reservation_code', `%${search.trim()}%`)
            .orWhereILike('whatsapp_number', `%${search.trim()}%`);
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

    const [reservations, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      reservations,
      total: Number(totalCount?.count || 0),
    };
  }

  static async findById(id) {
    return db(this.tableName).select(this.defaultSelect).where({ id }).first();
  }

  static async findByCode(reservationCode) {
    return db(this.tableName)
      .select(this.defaultSelect)
      .whereILike('reservation_code', reservationCode.trim())
      .first();
  }

  static async create(payload) {
    const [reservation] = await db(this.tableName)
      .insert({
        ...payload,
        created_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return reservation;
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
