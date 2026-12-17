/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('faqs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('question', 300).notNullable();
    table.text('answer').notNullable();
    table.string('category', 50).notNullable().defaultTo('Umum');
    table.integer('display_order').notNullable().defaultTo(0);
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.index(['category']);
    table.index(['is_active']);
    table.index(['display_order']);
  });

  await knex.raw(
    "ALTER TABLE faqs ADD CONSTRAINT faqs_category_check CHECK (category IN ('Umum', 'Adopsi', 'Kafe & Reservasi', 'Catroom'))"
  );
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('faqs');
};
