/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('cat_photos', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('cat_id')
      .notNullable()
      .references('id')
      .inTable('cats')
      .onDelete('CASCADE');
    table.text('photo_url').notNullable();
    table.boolean('is_primary').notNullable().defaultTo(false);
    table.integer('display_order').notNullable().defaultTo(1);
    table.timestamp('created_at').defaultTo(knex.fn.now());

    table.index(['cat_id']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('cat_photos');
};
