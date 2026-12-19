export async function up(knex) {
  await knex.schema.alterTable('menus', (table) => {
    table.boolean('is_best_seller').notNullable().defaultTo(false);
    table.index(['is_best_seller']);
  });
}

export async function down(knex) {
  await knex.schema.alterTable('menus', (table) => {
    table.dropIndex(['is_best_seller']);
    table.dropColumn('is_best_seller');
  });
}
