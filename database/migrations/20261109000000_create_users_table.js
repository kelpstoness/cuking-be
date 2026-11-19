/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('users', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('full_name', 150).notNullable();
    table.string('email', 150).notNullable().unique();
    table.string('password_hash', 255).nullable();
    table.string('whatsapp_number', 30).nullable();
    table.text('city_or_address').nullable();
    table.text('avatar_url').nullable();
    table.string('role', 20).notNullable().defaultTo('user');
    table.boolean('is_simulated').notNullable().defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.index(['email']);
    table.index(['role']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('users');
};
