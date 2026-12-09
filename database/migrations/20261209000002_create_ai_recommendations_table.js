/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('ai_recommendations', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('preference_id')
      .notNullable()
      .references('id')
      .inTable('user_preferences')
      .onDelete('CASCADE');
    table
      .uuid('user_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table
      .uuid('cat_id')
      .notNullable()
      .references('id')
      .inTable('cats')
      .onDelete('CASCADE');

    table.integer('rank_order').notNullable();
    table.decimal('match_score', 5, 4).notNullable();
    table.jsonb('match_reasons').notNullable().defaultTo('[]');
    table.timestamp('created_at').defaultTo(knex.fn.now());

    table.unique(['preference_id', 'cat_id']);
    table.index(['user_id']);
    table.index(['preference_id']);
    table.index(['cat_id']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('ai_recommendations');
};
