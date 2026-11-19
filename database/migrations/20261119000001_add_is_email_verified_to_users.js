/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.alterTable('users', (table) => {
    table.boolean('is_email_verified').notNullable().defaultTo(false);
  });

  // Automatically mark existing admins and Google OAuth users as verified
  await knex('users')
    .where('role', 'admin')
    .orWhereNull('password_hash')
    .update({ is_email_verified: true });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('is_email_verified');
  });
};
