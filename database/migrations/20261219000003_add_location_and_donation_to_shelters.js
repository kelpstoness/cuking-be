/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.alterTable('shelters', (table) => {
    table.text('address').nullable();
    table.text('google_maps_url').nullable();
    table.jsonb('donation_accounts').notNullable().defaultTo('[]');
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.alterTable('shelters', (table) => {
    table.dropColumn('donation_accounts');
    table.dropColumn('google_maps_url');
    table.dropColumn('address');
  });
};
