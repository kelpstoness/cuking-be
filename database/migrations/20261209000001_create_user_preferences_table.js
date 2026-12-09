/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('user_preferences', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('adopter_code', 10).unique().notNullable();
    table
      .uuid('user_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');

    // 10 AI Core Features ("data dict calon_adopter")
    table.string('housing_type', 20).notNullable();
    table.string('care_location', 50).notNullable();
    table.string('existing_cat_count', 10).notNullable();
    table.smallint('has_children').notNullable();
    table.smallint('cat_experience').notNullable();
    table.string('daily_alone_hours', 10).notNullable();
    table.smallint('pref_friendly').notNullable();
    table.smallint('pref_energy').notNullable();
    table.string('pref_gender', 10).notNullable().defaultTo('Tidak Ada');
    table.string('pref_age', 10).notNullable().defaultTo('Tidak Ada');

    table.jsonb('encoded_features').nullable();
    table.boolean('is_active').notNullable().defaultTo(true);
    table.boolean('is_simulated').notNullable().defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.index(['user_id']);
    table.index(['is_active']);
    table.index(['adopter_code']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('user_preferences');
};
