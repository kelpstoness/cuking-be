/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('adoption_tickets', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('ticket_code', 20).unique().notNullable();
    table
      .uuid('user_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table
      .uuid('cat_id')
      .notNullable()
      .references('id')
      .inTable('cats')
      .onDelete('RESTRICT');
    table
      .uuid('preference_id')
      .notNullable()
      .references('id')
      .inTable('user_preferences')
      .onDelete('RESTRICT');
    // Anti-bypass DB lock: every ticket MUST come from an AI recommendation
    table
      .uuid('recommendation_id')
      .notNullable()
      .references('id')
      .inTable('ai_recommendations')
      .onDelete('RESTRICT');

    // Applicant Contact Snapshot
    table.string('applicant_name', 100).notNullable();
    table.string('whatsapp_number', 30).notNullable();
    table.text('city_or_address').notNullable();

    // 5 Hard Filter Fields ("data dict calon_adopter" post-recommendation form)
    table.string('financial_readiness', 10).notNullable();
    table.string('existing_cats_sterilized', 15).notNullable();
    table.string('occupation', 100).notNullable();
    table.text('adoption_reason').notNullable();
    table.string('readiness_level', 20).notNullable();
    table.boolean('is_commitment_agreed').notNullable().defaultTo(true);

    // Red & Yellow Flag Indicators for Admin Dashboard
    table.boolean('has_red_flag').notNullable().defaultTo(false);
    table.string('risk_level', 25).notNullable().defaultTo('Aman');
    table.jsonb('red_flag_reasons').notNullable().defaultTo('[]');

    // Offline Interview Scheduling
    table.date('proposed_interview_date').notNullable();
    table.string('proposed_interview_time', 30).nullable();
    table.date('scheduled_interview_date').nullable();
    table.string('scheduled_interview_time', 30).nullable();

    // Ticket Workflow Status & Review Metadata
    table.string('status', 35).notNullable().defaultTo('Menunggu Konfirmasi WA');
    table.text('admin_notes').nullable();
    table.text('return_reason').nullable();
    table
      .uuid('reviewed_by')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.timestamp('reviewed_at').nullable();

    table.boolean('is_simulated').notNullable().defaultTo(false);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.index(['ticket_code']);
    table.index(['user_id']);
    table.index(['cat_id']);
    table.index(['status']);
    table.index(['risk_level']);
    table.index(['has_red_flag']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('adoption_tickets');
};
