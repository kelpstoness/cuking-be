export async function up(knex) {
  await knex.schema.alterTable('site_settings', (table) => {
    table.integer('cat_area_htm').nullable();
    table.integer('cat_area_htm_promo').nullable();
    table.text('cat_area_htm_note').nullable();
    table.integer('cat_area_max_guests').nullable();
  });
}

export async function down(knex) {
  await knex.schema.alterTable('site_settings', (table) => {
    table.dropColumn('cat_area_htm');
    table.dropColumn('cat_area_htm_promo');
    table.dropColumn('cat_area_htm_note');
    table.dropColumn('cat_area_max_guests');
  });
}
