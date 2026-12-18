import { describe, it, expect, vi, beforeEach } from 'vitest';

const { firstMock, orderByMock, dbMock } = vi.hoisted(() => {
  const first = vi.fn();
  const orderBy = vi.fn();
  const db = vi.fn(() => {
    const chain = {
      leftJoin: vi.fn(() => chain),
      select: vi.fn(() => chain),
      where: vi.fn(() => chain),
      first,
      orderBy,
    };
    return chain;
  });
  return { firstMock: first, orderByMock: orderBy, dbMock: db };
});

vi.mock('../../src/config/database.js', () => ({ db: dbMock }));

import { CatRepository } from '../../src/repositories/cat.repository.js';

describe('CatRepository Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('findOneWithRelations includes both top-level shelter_name and nested shelter object', async () => {
    firstMock.mockResolvedValueOnce({
      id: 'cat-1',
      cat_code: 'BK001',
      name: 'Petsy',
      shelter_id: 'shelter-1',
      shelter_name: 'Rumah Kucing Depok',
      shelter_contact_info: '08123456789',
      weight_kg: null,
    });
    orderByMock.mockResolvedValueOnce([]);

    const cat = await CatRepository.findById('cat-1');

    expect(cat.shelter_name).toBe('Rumah Kucing Depok');
    expect(cat.shelter).toEqual({
      id: 'shelter-1',
      name: 'Rumah Kucing Depok',
      contact_info: '08123456789',
    });
    expect(cat.weight_kg).toBeNull();
  });
});
