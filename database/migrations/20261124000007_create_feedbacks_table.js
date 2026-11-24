/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('feedbacks', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table
      .uuid('user_id')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.string('customer_name', 100).notNullable();
    table.smallint('rating').notNullable();
    table.text('comment').notNullable();
    table.string('sentiment_label', 20).nullable();
    table.decimal('sentiment_confidence', 5, 4).nullable();
    table.boolean('is_wa_notified').notNullable().defaultTo(false);
    table.boolean('is_simulated').notNullable().defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());

    table.index(['user_id']);
    table.index(['rating']);
    table.index(['sentiment_label']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('feedbacks');
};
