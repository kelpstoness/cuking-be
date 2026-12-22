/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.alterTable('site_settings', (table) => {
    table.jsonb('cat_area_rules').notNullable().defaultTo('[]');
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.alterTable('site_settings', (table) => {
    table.dropColumn('cat_area_rules');
  });
};
