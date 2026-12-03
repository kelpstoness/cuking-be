/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('chatbot_knowledge', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('title', 200).notNullable();
    table.string('category', 50).notNullable().defaultTo('Umum');
    table.text('content').notNullable();
    table.jsonb('tags').notNullable().defaultTo('[]');
    table.string('source_type', 30).notNullable().defaultTo('manual');
    table.string('source_filename', 255).nullable();
    table.boolean('is_active').notNullable().defaultTo(true);
    table
      .uuid('created_by')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table
      .uuid('updated_by')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.index(['category']);
    table.index(['is_active']);
    table.index(['updated_at']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('chatbot_knowledge');
};
