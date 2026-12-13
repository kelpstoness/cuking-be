/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.raw(`
    ALTER TABLE adoption_tickets
      ALTER COLUMN user_id DROP NOT NULL,
      DROP CONSTRAINT IF EXISTS adoption_tickets_user_id_foreign,
      DROP CONSTRAINT IF EXISTS adoption_tickets_preference_id_foreign,
      DROP CONSTRAINT IF EXISTS adoption_tickets_recommendation_id_foreign,
      ADD CONSTRAINT adoption_tickets_user_id_foreign
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      ADD CONSTRAINT adoption_tickets_preference_id_foreign
        FOREIGN KEY (preference_id) REFERENCES user_preferences(id) ON DELETE SET NULL,
      ADD CONSTRAINT adoption_tickets_recommendation_id_foreign
        FOREIGN KEY (recommendation_id) REFERENCES ai_recommendations(id) ON DELETE SET NULL;
  `);
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.raw(`
    ALTER TABLE adoption_tickets
      DROP CONSTRAINT IF EXISTS adoption_tickets_user_id_foreign,
      DROP CONSTRAINT IF EXISTS adoption_tickets_preference_id_foreign,
      DROP CONSTRAINT IF EXISTS adoption_tickets_recommendation_id_foreign,
      ADD CONSTRAINT adoption_tickets_user_id_foreign
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      ADD CONSTRAINT adoption_tickets_preference_id_foreign
        FOREIGN KEY (preference_id) REFERENCES user_preferences(id) ON DELETE RESTRICT,
      ADD CONSTRAINT adoption_tickets_recommendation_id_foreign
        FOREIGN KEY (recommendation_id) REFERENCES ai_recommendations(id) ON DELETE RESTRICT;
  `);
};
