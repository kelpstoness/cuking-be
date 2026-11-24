/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('site_settings', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('cafe_name', 100).notNullable().defaultTo('Bilik Kucing Cat Cafe');
    table.text('tagline').nullable();
    table.jsonb('hero_image_urls').notNullable().defaultTo('[]');
    table.text('address').notNullable();
    table.text('google_maps_url').nullable();
    table.string('opening_hours', 150).notNullable();
    table.string('whatsapp_number', 30).notNullable();
    table.string('email_contact', 150).nullable();
    table.string('instagram_handle', 100).nullable();
    table.text('chatbot_knowledge_base').nullable();
    table.string('default_meta_title', 150).nullable();
    table.string('default_meta_description', 300).nullable();
    table
      .uuid('updated_by')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.timestamp('updated_at').defaultTo(knex.fn.now());
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('site_settings');
};
