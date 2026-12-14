/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.alterTable('articles', (table) => {
    table.string('focus_keyword', 100).nullable();
    table.jsonb('tags').notNullable().defaultTo('[]');
    table.boolean('is_noindex').notNullable().defaultTo(false);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.alterTable('articles', (table) => {
    table.dropColumn('is_noindex');
    table.dropColumn('tags');
    table.dropColumn('focus_keyword');
  });
};
