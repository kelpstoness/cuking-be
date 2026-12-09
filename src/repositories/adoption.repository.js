import { db } from '../config/database.js';

const ACTIVE_TICKET_STATUSES = [
  'Menunggu Konfirmasi WA',
  'Jadwal Wawancara Disepakati',
  'Wawancara Selesai',
];

export class AdoptionRepository {
  static get preferencesTable() {
    return 'user_preferences';
  }

  static get recommendationsTable() {
    return 'ai_recommendations';
  }

  static get ticketsTable() {
    return 'adoption_tickets';
  }

  static get trainingPairsTable() {
    return 'ai_training_pairs';
  }

  static async getNextAdopterCode() {
    const rows = await db(this.preferencesTable)
      .select('adopter_code')
      .whereILike('adopter_code', 'U%');

    let maxNum = 0;
    for (const r of rows) {
      const match = /^U(\d+)$/i.exec(String(r.adopter_code || '').trim());
      if (match) {
        const num = Number(match[1]);
        if (num > maxNum) maxNum = num;
      }
    }
    return `U${String(maxNum + 1).padStart(3, '0')}`;
  }

  static async createPreferenceAndRecommendations(userId, prefPayload, scoredItems = []) {
    return db.transaction(async (trx) => {
      await trx(this.preferencesTable)
        .where({ user_id: userId, is_active: true })
        .update({ is_active: false, updated_at: trx.fn.now() });

      const [preference] = await trx(this.preferencesTable)
        .insert({
          ...prefPayload,
          user_id: userId,
          is_active: true,
          created_at: trx.fn.now(),
          updated_at: trx.fn.now(),
        })
        .returning('*');

      let recommendations = [];
      if (scoredItems.length > 0) {
        const recRows = scoredItems.map((item, idx) => ({
          preference_id: preference.id,
          user_id: userId,
          cat_id: item.cat.id,
          rank_order: idx + 1,
          cosine_score: item.cosine_score,
          total_penalty: item.total_penalty,
          raw_match_score: item.raw_match_score,
          final_priority_score: item.final_priority_score,
          penalty_details: JSON.stringify(item.penalty_details || []),
          match_reasons: item.match_reasons,
          post_processing_note: item.post_processing_note || null,
          created_at: trx.fn.now(),
        }));

        const insertedRecs = await trx(this.recommendationsTable).insert(recRows).returning('*');

        const pairRows = scoredItems.map((item) => ({
          preference_id: preference.id,
          cat_id: item.cat.id,
          feature_snapshot: JSON.stringify(item.feature_snapshot || {}),
          target_kecocokan: item.raw_match_score,
          labeling_source: 'cosine_penalty',
          created_at: trx.fn.now(),
        }));

        await trx(this.trainingPairsTable).insert(pairRows);

        const catMap = new Map(scoredItems.map((s) => [s.cat.id, s.cat]));
        recommendations = insertedRecs.map((rec) => {
          const c = catMap.get(rec.cat_id);
          return {
            ...rec,
            cosine_score: Number(rec.cosine_score),
            total_penalty: Number(rec.total_penalty),
            raw_match_score: Number(rec.raw_match_score),
            final_priority_score: Number(rec.final_priority_score),
            cat: c
              ? {
                  id: c.id,
                  cat_code: c.cat_code,
                  name: c.name,
                  photo_url: c.photo_url,
                  age_category: c.age_category,
                  gender: c.gender,
                  weight_kg: c.weight_kg,
                  friendliness_score: c.friendliness_score,
                  energy_level: c.energy_level,
                  status: c.status,
                  is_in_cafe: c.is_in_cafe,
                }
              : null,
          };
        });
      }

      return { preference, recommendations };
    });
  }

  static async findActivePreferenceByUserId(userId) {
    return db(this.preferencesTable)
      .select('*')
      .where({ user_id: userId, is_active: true })
      .orderBy('created_at', 'desc')
      .first();
  }

  static async findPreferenceById(id) {
    return db(this.preferencesTable).select('*').where({ id }).first();
  }

  static async findRecommendationsByPreferenceId(preferenceId) {
    const rows = await db(`${this.recommendationsTable} as rec`)
      .join('cats as c', 'rec.cat_id', 'c.id')
      .select(
        'rec.*',
        'c.cat_code',
        'c.name as cat_name',
        'c.photo_url as cat_photo_url',
        'c.age_category as cat_age_category',
        'c.gender as cat_gender',
        'c.weight_kg as cat_weight_kg',
        'c.friendliness_score as cat_friendliness_score',
        'c.energy_level as cat_energy_level',
        'c.status as cat_status',
        'c.is_in_cafe as cat_is_in_cafe'
      )
      .where('rec.preference_id', preferenceId)
      .orderBy('rec.rank_order', 'asc');

    return rows.map((r) => {
      const {
        cat_code,
        cat_name,
        cat_photo_url,
        cat_age_category,
        cat_gender,
        cat_weight_kg,
        cat_friendliness_score,
        cat_energy_level,
        cat_status,
        cat_is_in_cafe,
        ...recFields
      } = r;

      return {
        ...recFields,
        cosine_score: Number(recFields.cosine_score),
        total_penalty: Number(recFields.total_penalty),
        raw_match_score: Number(recFields.raw_match_score),
        final_priority_score: Number(recFields.final_priority_score),
        cat: {
          id: recFields.cat_id,
          cat_code,
          name: cat_name,
          photo_url: cat_photo_url,
          age_category: cat_age_category,
          gender: cat_gender,
          weight_kg: cat_weight_kg !== null ? Number(cat_weight_kg) : null,
          friendliness_score: cat_friendliness_score,
          energy_level: cat_energy_level,
          status: cat_status,
          is_in_cafe: cat_is_in_cafe,
        },
      };
    });
  }

  static async findRecommendationById(id) {
    return db(this.recommendationsTable).select('*').where({ id }).first();
  }

  static async findActiveRecommendationForUserCat(userId, catId) {
    const row = await db(`${this.recommendationsTable} as rec`)
      .join(`${this.preferencesTable} as pref`, 'rec.preference_id', 'pref.id')
      .select(
        'rec.id as recommendation_id',
        'rec.preference_id',
        'rec.rank_order',
        'rec.cosine_score',
        'rec.total_penalty',
        'rec.raw_match_score',
        'rec.final_priority_score',
        'rec.penalty_details',
        'rec.match_reasons'
      )
      .where({
        'rec.user_id': userId,
        'rec.cat_id': catId,
        'pref.is_active': true,
      })
      .orderBy('rec.created_at', 'desc')
      .first();

    if (!row) return null;
    return {
      ...row,
      cosine_score: Number(row.cosine_score),
      total_penalty: Number(row.total_penalty),
      raw_match_score: Number(row.raw_match_score),
      final_priority_score: Number(row.final_priority_score),
    };
  }

  static async findTicketByCode(ticketCode) {
    return db(this.ticketsTable).select('*').where({ ticket_code: ticketCode }).first();
  }

  static async findActiveTicketByUserAndCat(userId, catId) {
    return db(this.ticketsTable)
      .select('*')
      .where({ user_id: userId, cat_id: catId })
      .whereIn('status', ACTIVE_TICKET_STATUSES)
      .first();
  }

  static async countOtherActiveInterviewTicketsForCat(catId, excludeTicketId) {
    const row = await db(this.ticketsTable)
      .count('id as count')
      .where({ cat_id: catId })
      .whereIn('status', ['Jadwal Wawancara Disepakati', 'Wawancara Selesai'])
      .whereNot({ id: excludeTicketId })
      .first();

    return Number(row?.count || 0);
  }

  static async createTicket(payload) {
    const [created] = await db(this.ticketsTable)
      .insert({
        ...payload,
        created_at: db.fn.now(),
        updated_at: db.fn.now(),
      })
      .returning('*');

    return created;
  }

  static async findTicketById(id) {
    const row = await db(`${this.ticketsTable} as t`)
      .leftJoin('cats as c', 't.cat_id', 'c.id')
      .leftJoin(`${this.preferencesTable} as p`, 't.preference_id', 'p.id')
      .leftJoin(`${this.recommendationsTable} as r`, 't.recommendation_id', 'r.id')
      .leftJoin('users as u', 't.user_id', 'u.id')
      .select(
        't.*',
        'c.cat_code',
        'c.name as cat_name',
        'c.photo_url as cat_photo_url',
        'c.status as cat_status',
        'p.adopter_code',
        'p.housing_type as pref_housing_type',
        'p.care_location as pref_care_location',
        'p.existing_cat_count as pref_existing_cat_count',
        'p.has_children as pref_has_children',
        'p.cat_experience as pref_cat_experience',
        'p.daily_alone_hours as pref_daily_alone_hours',
        'r.rank_order as rec_rank_order',
        'r.raw_match_score as rec_raw_match_score',
        'r.cosine_score as rec_cosine_score',
        'r.total_penalty as rec_total_penalty',
        'r.match_reasons as rec_match_reasons',
        'u.email as user_email'
      )
      .where('t.id', id)
      .first();

    if (!row) return null;

    const {
      cat_code,
      cat_name,
      cat_photo_url,
      cat_status,
      adopter_code,
      pref_housing_type,
      pref_care_location,
      pref_existing_cat_count,
      pref_has_children,
      pref_cat_experience,
      pref_daily_alone_hours,
      rec_rank_order,
      rec_raw_match_score,
      rec_cosine_score,
      rec_total_penalty,
      rec_match_reasons,
      user_email,
      ...ticketFields
    } = row;

    return {
      ...ticketFields,
      user: { id: ticketFields.user_id, email: user_email },
      cat: {
        id: ticketFields.cat_id,
        cat_code,
        name: cat_name,
        photo_url: cat_photo_url,
        status: cat_status,
      },
      preference_summary: {
        id: ticketFields.preference_id,
        adopter_code,
        housing_type: pref_housing_type,
        care_location: pref_care_location,
        existing_cat_count: pref_existing_cat_count,
        has_children: pref_has_children,
        cat_experience: pref_cat_experience,
        daily_alone_hours: pref_daily_alone_hours,
      },
      recommendation_summary: {
        id: ticketFields.recommendation_id,
        rank_order: rec_rank_order,
        cosine_score: rec_cosine_score !== null ? Number(rec_cosine_score) : null,
        total_penalty: rec_total_penalty !== null ? Number(rec_total_penalty) : null,
        raw_match_score: rec_raw_match_score !== null ? Number(rec_raw_match_score) : null,
        match_reasons: rec_match_reasons,
      },
    };
  }

  static async findAllTickets({
    limit = 10,
    offset = 0,
    status,
    riskLevel,
    hasRedFlag,
    catId,
    userId,
    search,
  } = {}) {
    const applyFilters = (query) => {
      if (status && status.trim()) {
        query.where('t.status', status.trim());
      }
      if (riskLevel && riskLevel.trim()) {
        query.where('t.risk_level', riskLevel.trim());
      }
      if (typeof hasRedFlag === 'boolean') {
        query.where('t.has_red_flag', hasRedFlag);
      }
      if (catId && catId.trim()) {
        query.where('t.cat_id', catId.trim());
      }
      if (userId && userId.trim()) {
        query.where('t.user_id', userId.trim());
      }
      if (search && search.trim()) {
        const term = `%${search.trim()}%`;
        query.where((qb) => {
          qb.whereILike('t.ticket_code', term)
            .orWhereILike('t.applicant_name', term)
            .orWhereILike('t.whatsapp_number', term);
        });
      }
    };

    const listQuery = db(`${this.ticketsTable} as t`)
      .leftJoin('cats as c', 't.cat_id', 'c.id')
      .leftJoin(`${this.recommendationsTable} as r`, 't.recommendation_id', 'r.id')
      .select(
        't.*',
        'c.cat_code',
        'c.name as cat_name',
        'c.photo_url as cat_photo_url',
        'c.status as cat_status',
        'r.raw_match_score'
      )
      .modify(applyFilters)
      .orderBy('t.created_at', 'desc')
      .limit(limit)
      .offset(offset);

    const countQuery = db(`${this.ticketsTable} as t`)
      .count('t.id as count')
      .modify(applyFilters)
      .first();

    const [rows, totalCount] = await Promise.all([listQuery, countQuery]);
    return {
      tickets: rows.map((r) => ({
        ...r,
        raw_match_score: r.raw_match_score !== null ? Number(r.raw_match_score) : null,
      })),
      total: Number(totalCount?.count || 0),
    };
  }

  static async updateTicket(id, payload) {
    const [updated] = await db(this.ticketsTable)
      .where({ id })
      .update({
        ...payload,
        updated_at: db.fn.now(),
      })
      .returning('*');

    return updated;
  }

  static async createTrainingPair(payload) {
    const [created] = await db(this.trainingPairsTable)
      .insert({
        ...payload,
        created_at: db.fn.now(),
      })
      .returning('*');

    return created;
  }

  static async findTrainingPairs({ limit = 50, offset = 0, labelingSource } = {}) {
    const applyFilters = (q) => {
      if (labelingSource && labelingSource.trim()) {
        q.where('labeling_source', labelingSource.trim());
      }
    };

    const listQuery = db(this.trainingPairsTable)
      .select('*')
      .modify(applyFilters)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset);

    const countQuery = db(this.trainingPairsTable).count('id as count').modify(applyFilters).first();
    const [pairs, totalCount] = await Promise.all([listQuery, countQuery]);

    return {
      pairs: pairs.map((p) => ({
        ...p,
        target_kecocokan: Number(p.target_kecocokan),
      })),
      total: Number(totalCount?.count || 0),
    };
  }
}
