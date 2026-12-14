/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.alterTable('users', (table) => {
    table.string('google_id', 100).nullable().unique();
    table.string('google_email', 150).nullable();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('google_email');
    table.dropColumn('google_id');
  });
};
