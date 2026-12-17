/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('recommendation_reviews', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('user_id')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table
      .uuid('preference_id')
      .nullable()
      .references('id')
      .inTable('user_preferences')
      .onDelete('SET NULL');
    table.string('reviewer_name', 100).notNullable();
    table.smallint('rating').notNullable();
    table.text('comment').notNullable();
    table.string('sentiment_label', 20).nullable();
    table.decimal('sentiment_confidence', 5, 4).nullable();
    table.decimal('sentiment_score', 6, 4).nullable();
    table.decimal('sentiment_score_0_100', 7, 4).nullable();
    table.boolean('needs_review').notNullable().defaultTo(false);
    table.string('model_version', 120).nullable();
    table.string('analysis_source', 30).notNullable().defaultTo('rating_fallback');
    table.timestamp('created_at').defaultTo(knex.fn.now());

    table.index(['user_id']);
    table.index(['preference_id']);
    table.index(['rating']);
    table.index(['sentiment_label']);
    table.index(['needs_review']);
  });

  await knex.raw(
    'CREATE UNIQUE INDEX recommendation_reviews_user_pref_unique ON recommendation_reviews (user_id, preference_id) WHERE user_id IS NOT NULL AND preference_id IS NOT NULL'
  );
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('recommendation_reviews');
};
