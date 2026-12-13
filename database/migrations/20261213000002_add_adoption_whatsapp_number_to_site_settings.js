/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.alterTable('site_settings', (table) => {
    table.string('adoption_whatsapp_number', 30).nullable();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.alterTable('site_settings', (table) => {
    table.dropColumn('adoption_whatsapp_number');
  });
};
