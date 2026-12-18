import { db } from '../config/database.js';

const SORT_COLUMNS = {
  cat_code: 'cats.cat_code',
  name: 'cats.name',
  created_at: 'cats.created_at',
};

export class CatRepository {
  static get tableName() {
    return 'cats';
  }

  static get photosTable() {
    return 'cat_photos';
  }

  static get defaultSelect() {
    return [
      'cats.id',
      'cats.shelter_id',
      'cats.cat_code',
      'cats.name',
      'cats.photo_url',
      'cats.birth_year',
      'cats.age_category',
      'cats.gender',
      'cats.weight_kg',
      'cats.scratching_score',
      'cats.story',
      'cats.care_needs',
      'cats.status',
      'cats.req_housing',
      'cats.req_care_area',
      'cats.compatible_with_cats',
      'cats.requires_cat_companion',
      'cats.compatible_with_kids',
      'cats.biting_score',
      'cats.req_experience',
      'cats.friendliness_score',
      'cats.energy_level',
      'cats.needs_regular_play',
      'cats.deceased_date',
      'cats.is_in_cafe',
      'cats.is_simulated',
      'cats.created_at',
      'cats.updated_at',
    ];
  }

  static async attachPhotosMap(cats) {
    if (!cats || cats.length === 0) return [];
    const catIds = cats.map((c) => c.id);
    const photos = await db(this.photosTable)
      .select('id', 'cat_id', 'photo_url', 'is_primary', 'display_order', 'created_at')
      .whereIn('cat_id', catIds)
      .orderBy([
        { column: 'is_primary', order: 'desc' },
        { column: 'display_order', order: 'asc' },
      ]);

    const photoMap = new Map();
    for (const p of photos) {
      if (!photoMap.has(p.cat_id)) photoMap.set(p.cat_id, []);
      photoMap.get(p.cat_id).push(p);
    }

    return cats.map((c) => ({
      ...c,
      weight_kg: c.weight_kg !== null && c.weight_kg !== undefined ? Number(c.weight_kg) : null,
      photos: photoMap.get(c.id) || [],
    }));
  }

  /**
   * Find paginated cats with filters & batch-loaded cat_photos
   */
  static async findAll({
    limit = 12,
    offset = 0,
    status,
    ageCategory,
    gender,
    isInCafe,
    energyLevel,
    shelterId,
    includeDeceased = false,
    search,
    sortBy = 'cat_code',
    sortOrder = 'asc',
  } = {}) {
    const applyFilters = (query) => {
      if (!includeDeceased) {
        query.whereNull('cats.deceased_date');
      }
      if (status && status.trim()) {
        query.whereILike('cats.status', status.trim());
      }
      if (ageCategory && ageCategory.trim()) {
        query.whereILike('cats.age_category', ageCategory.trim());
      }
      if (gender && gender.trim()) {
        query.whereILike('cats.gender', gender.trim());
      }
      if (isInCafe && isInCafe.trim()) {
        query.whereILike('cats.is_in_cafe', isInCafe.trim());
      }
      if (energyLevel && energyLevel.trim()) {
        query.whereILike('cats.energy_level', energyLevel.trim());
      }
      if (shelterId && shelterId.trim()) {
        query.where('cats.shelter_id', shelterId.trim());
      }
      if (search && search.trim()) {
        const term = `%${search.trim()}%`;
        query.where((qb) => {
          qb.whereILike('cats.name', term).orWhereILike('cats.cat_code', term);
        });
      }
    };

    const normalizedSortBy = String(sortBy || 'cat_code').trim().toLowerCase();
    const orderColumn = SORT_COLUMNS[normalizedSortBy] || 'cats.cat_code';
    const orderDir = String(sortOrder || '').trim().toLowerCase() === 'desc' ? 'desc' : 'asc';

    const listQuery = db(this.tableName)
      .leftJoin('shelters', 'cats.shelter_id', 'shelters.id')
      .select([...this.defaultSelect, 'shelters.name as shelter_name'])
      .modify(applyFilters)
      .orderBy(orderColumn, orderDir)
      .limit(limit)
      .offset(offset);

    const countQuery = db(this.tableName).count('cats.id as count').modify(applyFilters).first();

    const [rows, totalCount] = await Promise.all([listQuery, countQuery]);
    const cats = await this.attachPhotosMap(rows);

    return {
      cats,
      total: Number(totalCount?.count || 0),
    };
  }

  static async findOneWithRelations(whereClause) {
    const row = await db(this.tableName)
      .leftJoin('shelters', 'cats.shelter_id', 'shelters.id')
      .select([
        ...this.defaultSelect,
        'shelters.name as shelter_name',
        'shelters.contact_info as shelter_contact_info',
      ])
      .where(whereClause)
      .first();

    if (!row) return null;

    const photos = await db(this.photosTable)
      .select('id', 'cat_id', 'photo_url', 'is_primary', 'display_order', 'created_at')
      .where({ cat_id: row.id })
      .orderBy([
        { column: 'is_primary', order: 'desc' },
        { column: 'display_order', order: 'asc' },
      ]);

    const { shelter_name, shelter_contact_info, ...catFields } = row;
    return {
      ...catFields,
      shelter_name: shelter_name || null,
      weight_kg:
        catFields.weight_kg !== null && catFields.weight_kg !== undefined
          ? Number(catFields.weight_kg)
          : null,
      shelter: row.shelter_id
        ? {
            id: row.shelter_id,
            name: shelter_name,
            contact_info: shelter_contact_info,
          }
        : null,
      photos,
    };
  }

  static async findById(id) {
    return this.findOneWithRelations({ 'cats.id': id });
  }

  static async findByCatCode(catCode) {
    const normalized = String(catCode || '').trim().toUpperCase();
    return this.findOneWithRelations({ 'cats.cat_code': normalized });
  }

  static async getNextCatCode() {
    const rows = await db(this.tableName).select('cat_code').whereILike('cat_code', 'BK%');
    let maxNum = 0;
    for (const r of rows) {
      const match = /^BK(\d+)$/i.exec(String(r.cat_code || '').trim());
      if (match) {
        const num = Number(match[1]);
        if (num > maxNum) maxNum = num;
      }
    }
    return `BK${String(maxNum + 1).padStart(3, '0')}`;
  }

  static async create(catPayload, photoUrls = []) {
    const createdId = await db.transaction(async (trx) => {
      const [inserted] = await trx(this.tableName)
        .insert({
          ...catPayload,
          created_at: trx.fn.now(),
          updated_at: trx.fn.now(),
        })
        .returning(['id']);

      if (photoUrls.length > 0) {
        await trx(this.photosTable).insert(
          photoUrls.map((url, idx) => ({
            cat_id: inserted.id,
            photo_url: url,
            is_primary: idx === 0,
            display_order: idx + 1,
          }))
        );
      }

      return inserted.id;
    });

    return this.findById(createdId);
  }

  static async update(id, catPayload, replacePhotoUrls = null) {
    await db.transaction(async (trx) => {
      await trx(this.tableName)
        .where({ id })
        .update({
          ...catPayload,
          updated_at: trx.fn.now(),
        });

      if (Array.isArray(replacePhotoUrls) && replacePhotoUrls.length > 0) {
        await trx(this.photosTable).where({ cat_id: id }).del();
        await trx(this.photosTable).insert(
          replacePhotoUrls.map((url, idx) => ({
            cat_id: id,
            photo_url: url,
            is_primary: idx === 0,
            display_order: idx + 1,
          }))
        );
      }
    });

    return this.findById(id);
  }

  static async delete(id) {
    return db(this.tableName).where({ id }).del();
  }

  static async findForAiFeed({ status, updatedAfter, includeDeceased = false } = {}) {
    const query = db(this.tableName).select(this.defaultSelect).orderBy('cats.cat_code', 'asc');

    if (!includeDeceased) {
      query.whereNull('cats.deceased_date');
    }
    if (status && status.trim()) {
      query.whereILike('cats.status', status.trim());
    }
    if (updatedAfter) {
      query.where('cats.updated_at', '>=', updatedAfter);
    }

    const rows = await query;
    return rows.map((c) => ({
      ...c,
      weight_kg: c.weight_kg !== null && c.weight_kg !== undefined ? Number(c.weight_kg) : null,
    }));
  }
}
