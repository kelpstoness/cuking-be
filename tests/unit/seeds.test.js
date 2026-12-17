import { describe, it, expect, vi } from 'vitest';
import { seed as seedUsers } from '../../database/seeds/01_seed_users.js';
import { seed as seedShelters } from '../../database/seeds/02_seed_shelters.js';
import { seed as seedCms } from '../../database/seeds/03_seed_cms.js';
import { seed as seedReservationsFeedbacks } from '../../database/seeds/04_seed_reservations_feedbacks.js';
import { seed as seedKnowledge } from '../../database/seeds/05_seed_chatbot_knowledge.js';
import { seed as seedCats } from '../../database/seeds/06_seed_cats.js';
import { seed as seedFaqs } from '../../database/seeds/07_seed_faqs.js';

const createMockKnex = ({ hasExistingData }) => {
  const insertedTables = [];
  const delCalledTables = [];

  const knex = (tableName) => {
    const query = {
      select: vi.fn(() => query),
      orderBy: vi.fn(() => query),
      first: vi.fn(async () => (hasExistingData ? { id: `existing-${tableName}` } : undefined)),
      del: vi.fn(async () => {
        delCalledTables.push(tableName);
        return 0;
      }),
      insert: vi.fn((rows) => {
        insertedTables.push(tableName);
        const insertedRows = Array.isArray(rows)
          ? rows.map((r, idx) => ({ id: r.id || `new-${tableName}-${idx}`, ...r }))
          : [];
        const insertChain = Promise.resolve(insertedRows);
        insertChain.returning = vi.fn(async () => insertedRows);
        return insertChain;
      }),
    };

    // Shelters lookup in 06_seed_cats awaits `.orderBy(...)` directly
    query.orderBy.mockImplementation(() => {
      const p = Promise.resolve([{ id: 'shelter-1', name: 'Shelter 1' }]);
      return p;
    });

    return query;
  };

  knex.fn = { now: () => 'NOW()' };

  return { knex, insertedTables, delCalledTables };
};

describe('Non-destructive Idempotent Database Seeds (01..07)', () => {
  const allSeeds = [
    { name: '01_seed_users', fn: seedUsers, expectedTables: ['users'] },
    { name: '02_seed_shelters', fn: seedShelters, expectedTables: ['shelters'] },
    {
      name: '03_seed_cms',
      fn: seedCms,
      expectedTables: ['menus', 'promos', 'articles', 'site_settings'],
    },
    {
      name: '04_seed_reservations_feedbacks',
      fn: seedReservationsFeedbacks,
      expectedTables: ['reservations', 'feedbacks'],
    },
    {
      name: '05_seed_chatbot_knowledge',
      fn: seedKnowledge,
      expectedTables: ['chatbot_knowledge'],
    },
    { name: '06_seed_cats', fn: seedCats, expectedTables: ['cats', 'cat_photos'] },
    { name: '07_seed_faqs', fn: seedFaqs, expectedTables: ['faqs'] },
  ];

  it('never deletes or inserts when tables already contain data', async () => {
    for (const entry of allSeeds) {
      const { knex, insertedTables, delCalledTables } = createMockKnex({ hasExistingData: true });
      await entry.fn(knex);

      expect(delCalledTables, `${entry.name} should never call del()`).toEqual([]);
      expect(insertedTables, `${entry.name} should skip insert when populated`).toEqual([]);
    }
  });

  it('inserts initial records cleanly without deleting when tables are empty', async () => {
    for (const entry of allSeeds) {
      const { knex, insertedTables, delCalledTables } = createMockKnex({ hasExistingData: false });
      await entry.fn(knex);

      expect(delCalledTables, `${entry.name} should never call del()`).toEqual([]);
      expect(insertedTables, `${entry.name} should seed empty tables`).toEqual(entry.expectedTables);
    }
  });
});
