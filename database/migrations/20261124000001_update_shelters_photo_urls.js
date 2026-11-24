/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.alterTable('shelters', (table) => {
    table.jsonb('photo_urls').notNullable().defaultTo('[]');
  });

  // Migrate existing photo_url data into photo_urls array
  await knex.raw(`
    UPDATE shelters
    SET photo_urls = CASE
      WHEN photo_url IS NOT NULL AND photo_url <> '' THEN jsonb_build_array(photo_url)
      ELSE '[]'::jsonb
    END
  `);
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.alterTable('shelters', (table) => {
    table.dropColumn('photo_urls');
  });
};
