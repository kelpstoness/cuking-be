/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('ai_training_pairs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('preference_id')
      .notNullable()
      .references('id')
      .inTable('user_preferences')
      .onDelete('CASCADE');
    table
      .uuid('cat_id')
      .notNullable()
      .references('id')
      .inTable('cats')
      .onDelete('CASCADE');
    table.jsonb('feature_snapshot').notNullable();
    table.decimal('target_kecocokan', 5, 4).notNullable();
    table.string('labeling_source', 30).notNullable().defaultTo('cosine_penalty');
    table.timestamp('created_at').defaultTo(knex.fn.now());

    table.index(['preference_id']);
    table.index(['cat_id']);
    table.index(['labeling_source']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('ai_training_pairs');
};
