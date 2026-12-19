import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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
  const originalRecUrl = env.AI_MODEL.RECOMMENDATION_URL;
  const originalCatWebhookUrl = env.AI_MODEL.CAT_WEBHOOK_URL;
  const originalRagUrl = env.RAG.WEBHOOK_URL;
  const originalSentimentUrl = env.SENTIMENT.BASE_URL;
  const originalModelReviewSentimentUrl = env.MODEL_REVIEW_SENTIMENT.BASE_URL;

  beforeEach(() => {
    env.WA_WEBHOOK.URL = '';
    env.AI_MODEL.RECOMMENDATION_URL = '';
    env.AI_MODEL.CAT_WEBHOOK_URL = '';
    env.RAG.WEBHOOK_URL = '';
    env.SENTIMENT.BASE_URL = '';
    env.MODEL_REVIEW_SENTIMENT.BASE_URL = '';
  });

  afterEach(() => {
    env.WA_WEBHOOK.URL = originalWaUrl;
    env.AI_MODEL.RECOMMENDATION_URL = originalRecUrl;
    env.AI_MODEL.CAT_WEBHOOK_URL = originalCatWebhookUrl;
    env.RAG.WEBHOOK_URL = originalRagUrl;
    env.SENTIMENT.BASE_URL = originalSentimentUrl;
    env.MODEL_REVIEW_SENTIMENT.BASE_URL = originalModelReviewSentimentUrl;
    vi.restoreAllMocks();
  });

  it('GET / should return basic api info', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('name', 'Capstone REST API');
    expect(res.body).toHaveProperty('version', '1.0.0');
  });

  it('GET /api/v1/health should return operational status with unconfigured whatsapp_webhook and AI services by default', async () => {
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
    expect(res.body.data.services.ai_recommendation).toEqual({
      status: 'unconfigured',
      http_status: null,
      latency_ms: null,
    });
    expect(res.body.data.services.ai_chatbot).toEqual({
      status: 'unconfigured',
      http_status: null,
      latency_ms: null,
    });
    expect(res.body.data.services.ai_sentiment).toEqual({
      status: 'unconfigured',
      http_status: null,
      latency_ms: null,
    });
    expect(res.body.data.services.ai_model_review_sentiment).toEqual({
      status: 'unconfigured',
      http_status: null,
      latency_ms: null,
    });
  });

  it('GET /api/v1/health should report AI services connected (with / fallback), degraded, and disconnected while keeping HTTP 200', async () => {
    env.AI_MODEL.RECOMMENDATION_URL = 'https://rec.bilikkucing.test/recommendations';
    env.RAG.WEBHOOK_URL = 'https://chat.bilikkucing.test/events';
    env.SENTIMENT.BASE_URL = 'https://sentiment.bilikkucing.test';
    env.MODEL_REVIEW_SENTIMENT.BASE_URL = 'https://review-sentiment.bilikkucing.test';

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (targetUrl) => {
      if (targetUrl === 'https://rec.bilikkucing.test/health') {
        return { ok: false, status: 404 };
      }
      if (targetUrl === 'https://rec.bilikkucing.test/') {
        return { ok: true, status: 200 };
      }
      if (targetUrl === 'https://chat.bilikkucing.test/health') {
        return { ok: false, status: 503 };
      }
      if (targetUrl === 'https://sentiment.bilikkucing.test/health') {
        throw new Error('ECONNREFUSED');
      }
      if (targetUrl === 'https://review-sentiment.bilikkucing.test/health') {
        return { ok: true, status: 200 };
      }
      return { ok: false, status: 500 };
    });

    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.data.services.ai_recommendation).toMatchObject({
      status: 'connected',
      http_status: 200,
    });
    expect(typeof res.body.data.services.ai_recommendation.latency_ms).toBe('number');
    expect(res.body.data.services.ai_chatbot).toMatchObject({
      status: 'degraded',
      http_status: 503,
    });
    expect(res.body.data.services.ai_sentiment).toEqual({
      status: 'disconnected',
      http_status: null,
      latency_ms: null,
    });
    expect(res.body.data.services.ai_model_review_sentiment).toMatchObject({
      status: 'connected',
      http_status: 200,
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

  it('GET /api/v1/non-existent-route should return 404 with request_id correlation', async () => {
    const res = await request(app).get('/api/v1/non-existent-route');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.headers['x-request-id']).toMatch(/^[a-f0-9]{8}$/);
    expect(res.body.request_id).toBe(res.headers['x-request-id']);

    const echoed = await request(app)
      .get('/api/v1/non-existent-route')
      .set('X-Request-Id', 'fe-trace-9012');
    expect(echoed.status).toBe(404);
    expect(echoed.headers['x-request-id']).toBe('fe-trace-9012');
    expect(echoed.body.request_id).toBe('fe-trace-9012');

    const sanitized = await request(app)
      .get('/api/v1/non-existent-route')
      .set('X-Request-Id', 'bad header with spaces');
    expect(sanitized.status).toBe(404);
    expect(sanitized.headers['x-request-id']).toMatch(/^[a-f0-9]{8}$/);
    expect(sanitized.body.request_id).toBe(sanitized.headers['x-request-id']);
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

