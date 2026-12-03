/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex('chatbot_knowledge')
    .whereIn('category', ['Umum', 'FAQ'])
    .update({ category: 'FAQ & Umum' });

  await knex.schema.alterTable('chatbot_knowledge', (table) => {
    table.string('category', 50).notNullable().defaultTo('FAQ & Umum').alter();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.alterTable('chatbot_knowledge', (table) => {
    table.string('category', 50).notNullable().defaultTo('Umum').alter();
  });
};
