import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { env } from '../../src/config/env.js';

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
  const originalWaUrl = env.WA_WEBHOOK.URL;

  afterEach(() => {
    env.WA_WEBHOOK.URL = originalWaUrl;
    vi.restoreAllMocks();
  });

  it('GET / should return basic api info', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('name', 'Capstone REST API');
    expect(res.body).toHaveProperty('version', '1.0.0');
  });

  it('GET /api/v1/health should return operational status with unconfigured whatsapp_webhook by default', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.services.database).toBe('connected');
    expect(res.body.data.services.redis).toBe('connected');
    expect(res.body.data.services.whatsapp_webhook).toEqual({
      status: 'unconfigured',
      wa_ready: false,
      wa_state: null,
    });
  });

  it('GET /api/v1/health should report whatsapp_webhook connected, degraded, and disconnected cleanly without failing HTTP 200', async () => {
    env.WA_WEBHOOK.URL = 'https://wa.bilikkucing.test/webhook/events';
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ wa_ready: true, wa_state: 'ready' }),
    });
    const connectedRes = await request(app).get('/api/v1/health');
    expect(connectedRes.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://wa.bilikkucing.test/health',
      expect.objectContaining({ method: 'GET' })
    );
    expect(connectedRes.body.data.services.whatsapp_webhook).toEqual({
      status: 'connected',
      wa_ready: true,
      wa_state: 'ready',
    });

    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ wa_ready: false, wa_state: 'qr_ready' }),
    });
    const degradedRes = await request(app).get('/api/v1/health');
    expect(degradedRes.status).toBe(200);
    expect(degradedRes.body.data.services.whatsapp_webhook).toEqual({
      status: 'degraded',
      wa_ready: false,
      wa_state: 'qr_ready',
    });

    fetchSpy.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const disconnectedRes = await request(app).get('/api/v1/health');
    expect(disconnectedRes.status).toBe(200);
    expect(disconnectedRes.body.data.services.whatsapp_webhook).toEqual({
      status: 'disconnected',
      wa_ready: false,
      wa_state: null,
    });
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

