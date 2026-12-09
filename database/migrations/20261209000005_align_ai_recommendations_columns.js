const LEGACY_COLUMNS = [
  'cosine_score',
  'total_penalty',
  'raw_match_score',
  'final_priority_score',
  'penalty_details',
  'post_processing_note',
];

/**
 * Upgrade existing ai_recommendations tables created before commit a767f7ca
 * to the slimmed schema (`match_score`, `match_reasons jsonb`).
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const up = async (knex) => {
  const tableName = 'ai_recommendations';

  const hasMatchScore = await knex.schema.hasColumn(tableName, 'match_score');
  if (!hasMatchScore) {
    await knex.schema.alterTable(tableName, (table) => {
      table.decimal('match_score', 5, 4).nullable();
    });

    const hasFinalPriority = await knex.schema.hasColumn(tableName, 'final_priority_score');
    const hasRawMatch = await knex.schema.hasColumn(tableName, 'raw_match_score');

    const exprParts = [];
    if (hasFinalPriority) exprParts.push('final_priority_score');
    if (hasRawMatch) exprParts.push('raw_match_score');
    exprParts.push('0');

    await knex.raw(
      `UPDATE ai_recommendations SET match_score = LEAST(1, GREATEST(0, COALESCE(${exprParts.join(', ')})))`
    );
    await knex.raw('ALTER TABLE ai_recommendations ALTER COLUMN match_score SET NOT NULL');
  }

  const colsToDrop = [];
  for (const col of LEGACY_COLUMNS) {
    if (await knex.schema.hasColumn(tableName, col)) {
      colsToDrop.push(col);
    }
  }
  if (colsToDrop.length > 0) {
    await knex.schema.alterTable(tableName, (table) => {
      table.dropColumns(...colsToDrop);
    });
  }

  const matchReasonsCol = await knex('information_schema.columns')
    .select('data_type')
    .whereRaw('table_schema = current_schema()')
    .andWhere({ table_name: tableName, column_name: 'match_reasons' })
    .first();

  if (matchReasonsCol && matchReasonsCol.data_type !== 'jsonb') {
    await knex.raw(`
      ALTER TABLE ai_recommendations
      ALTER COLUMN match_reasons DROP DEFAULT,
      ALTER COLUMN match_reasons TYPE jsonb USING (
        CASE
          WHEN match_reasons IS NULL OR btrim(match_reasons::text) = '' OR btrim(match_reasons::text) = '[]'
            THEN '[]'::jsonb
          ELSE jsonb_build_array(match_reasons)
        END
      ),
      ALTER COLUMN match_reasons SET DEFAULT '[]'::jsonb,
      ALTER COLUMN match_reasons SET NOT NULL
    `);
  }
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export const down = async () => {
  // No-op: 20261209000002 already defines this canonical slimmed schema on fresh installs.
};
