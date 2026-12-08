/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('cats', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('shelter_id')
      .nullable()
      .references('id')
      .inTable('shelters')
      .onDelete('SET NULL');

    // [1 - 11] Identity, Display UI, & Pre-Filter AI
    table.string('cat_code', 10).unique().notNullable();
    table.string('name', 50).notNullable();
    table.text('photo_url').notNullable();
    table.smallint('birth_year').notNullable();
    table.string('age_category', 15).notNullable();
    table.string('gender', 10).notNullable();
    table.decimal('weight_kg', 4, 2).notNullable();
    table.smallint('scratching_score').notNullable().defaultTo(0);
    table.text('story').notNullable();
    table.text('care_needs').notNullable();
    table.string('status', 20).notNullable().defaultTo('Tersedia');

    // [12 - 21] AI Matchmaking Features & Display UI
    table.string('req_housing', 50).notNullable().defaultTo('Rumah tapak; Apartemen');
    table.string('req_care_area', 50).notNullable().defaultTo('Indoor');
    table.string('compatible_with_cats', 10).notNullable().defaultTo('Ya');
    table.string('requires_cat_companion', 10).notNullable().defaultTo('Tidak');
    table.string('compatible_with_kids', 10).notNullable().defaultTo('Ya');
    table.smallint('biting_score').notNullable().defaultTo(0);
    table.string('req_experience', 20).notNullable().defaultTo('Pemula');
    table.smallint('friendliness_score').notNullable().defaultTo(3);
    table.string('energy_level', 15).notNullable().defaultTo('Tinggi');
    table.string('needs_regular_play', 10).notNullable().defaultTo('Ya');

    // [22 - 23] Life & Cafe Status
    table.date('deceased_date').nullable();
    table.string('is_in_cafe', 10).notNullable().defaultTo('Ya');

    // System Metadata
    table.boolean('is_simulated').notNullable().defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.index(['cat_code']);
    table.index(['status']);
    table.index(['age_category']);
    table.index(['gender']);
    table.index(['is_in_cafe']);
    table.index(['shelter_id']);
    table.index(['updated_at']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('cats');
};
