/**
 * Allow direct cat adoption tickets without requiring Step-1 preference/recommendation refs.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.raw(`
    ALTER TABLE adoption_tickets
    ALTER COLUMN recommendation_id DROP NOT NULL,
    ALTER COLUMN preference_id DROP NOT NULL
  `);
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async () => {
  // No-op: cannot safely restore NOT NULL once direct-pick tickets without recommendations exist.
};
