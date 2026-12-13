import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';

// Mock DB and Redis checks before importing app
vi.mock('../../src/config/database.js', () => ({
  db: {
    raw: vi.fn().mockResolvedValue([1]),
    destroy: vi.fn(),
  },
  checkDbConnection: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/config/redis.js', () => ({
  redis: {
    status: 'ready',
    ping: vi.fn().mockResolvedValue('PONG'),
    call: vi.fn().mockResolvedValue([1, 1]),
    quit: vi.fn(),
  },
  checkRedisConnection: vi.fn().mockResolvedValue(true),
}));

import app, { parseCorsOrigin } from '../../src/app.js';

describe('HTTP Endpoints Integration Tests', () => {
  it('GET / should return basic api info', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('name', 'Capstone REST API');
    expect(res.body).toHaveProperty('version', '1.0.0');
  });

  it('GET /api/v1/health should return operational status', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.services.database).toBe('connected');
    expect(res.body.data.services.redis).toBe('connected');
  });

  it('GET /api/v1/non-existent-route should return 404', async () => {
    const res = await request(app).get('/api/v1/non-existent-route');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('parseCorsOrigin', () => {
  it('returns true for wildcard origin', () => {
    expect(parseCorsOrigin('*')).toBe(true);
  });

  it('returns single origin string without trailing slash', () => {
    expect(parseCorsOrigin('https://bilikkucing.com/')).toBe('https://bilikkucing.com');
  });

  it('splits comma-separated origins into clean array', () => {
    expect(parseCorsOrigin('https://bilikkucing.com/, https://www.bilikkucing.com/')).toEqual([
      'https://bilikkucing.com',
      'https://www.bilikkucing.com',
    ]);
  });
});

