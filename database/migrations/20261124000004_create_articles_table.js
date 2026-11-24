/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('articles', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('author_id')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.string('title', 200).notNullable();
    table.string('slug', 220).unique().notNullable();
    table.string('category', 50).notNullable().defaultTo('Edukasi');
    table.jsonb('image_urls').notNullable().defaultTo('[]');
    table.string('excerpt', 300).nullable();
    table.text('content').notNullable();
    table.string('status', 20).notNullable().defaultTo('Draft');
    table.string('meta_title', 200).nullable();
    table.string('meta_description', 300).nullable();
    table.timestamp('published_at').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.index(['slug']);
    table.index(['status']);
    table.index(['category']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('articles');
};
