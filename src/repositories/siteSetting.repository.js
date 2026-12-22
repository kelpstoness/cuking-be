import { db } from '../config/database.js';

export class SiteSettingRepository {
  static get tableName() {
    return 'site_settings';
  }

  static get defaultSelect() {
    return [
      'id',
      'cafe_name',
      'tagline',
      'logo_url',
      'hero_image_urls',
      'address',
      'google_maps_url',
      'opening_hours',
      'whatsapp_number',
      'adoption_whatsapp_number',
      'email_contact',
      'instagram_handle',
      'cat_area_htm',
      'cat_area_htm_promos',
      'cat_area_htm_note',
      'cat_area_max_guests',
      'cat_area_rules',
      'chatbot_knowledge_base',
      'default_meta_title',
      'default_meta_description',
      'updated_by',
      'updated_at',
    ];
  }

  /**
   * Get the singleton site_settings row
   */
  static async getFirst() {
    return db(this.tableName).select(this.defaultSelect).orderBy('updated_at', 'desc').first();
  }

  /**
   * Create initial site_settings row
   */
  static async create(payload) {
    const [settings] = await db(this.tableName)
      .insert({
        ...payload,
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return settings;
  }

  /**
   * Update site_settings by ID
   */
  static async update(id, payload) {
    const [updatedSettings] = await db(this.tableName)
      .where({ id })
      .update({
        ...payload,
        updated_at: db.fn.now(),
      })
      .returning(this.defaultSelect);

    return updatedSettings;
  }
}
