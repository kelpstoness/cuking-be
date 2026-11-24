/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  await knex.schema.createTable('reservations', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('reservation_code', 20).unique().notNullable();
    table
      .uuid('user_id')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');

    table.string('customer_name', 100).notNullable();
    table.string('whatsapp_number', 30).notNullable();
    table.string('customer_email', 150).nullable();
    table.date('reservation_date').notNullable();
    table.string('reservation_time', 30).notNullable();
    table.smallint('guest_count').notNullable().defaultTo(2);
    table.string('table_area', 50).nullable();
    table.text('special_requests').nullable();

    table.string('status', 30).notNullable().defaultTo('Menunggu Konfirmasi');
    table.string('table_number', 20).nullable();
    table.text('admin_notes').nullable();
    table
      .uuid('confirmed_by')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.timestamp('confirmed_at').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());

    table.index(['reservation_code']);
    table.index(['user_id']);
    table.index(['reservation_date']);
    table.index(['status']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async (knex) => {
  await knex.schema.dropTableIfExists('reservations');
};
