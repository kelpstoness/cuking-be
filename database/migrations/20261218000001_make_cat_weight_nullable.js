export async function up(knex) {
  await knex.schema.alterTable('cats', (table) => {
    table.decimal('weight_kg', 4, 2).nullable().alter();
  });
}

export async function down(knex) {
  await knex('cats').whereNull('weight_kg').update({ weight_kg: 0 });
  await knex.schema.alterTable('cats', (table) => {
    table.decimal('weight_kg', 4, 2).notNullable().alter();
  });
}
