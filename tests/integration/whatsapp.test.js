import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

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
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    del: vi.fn().mockResolvedValue(1),
    scan: vi.fn().mockResolvedValue(['0', []]),
    call: vi.fn().mockResolvedValue([1, 1]),
    quit: vi.fn(),
  },
  checkRedisConnection: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/repositories/user.repository.js');
vi.mock('../../src/repositories/siteSetting.repository.js');

import { env } from '../../src/config/env.js';
import { UserRepository } from '../../src/repositories/user.repository.js';
import { SiteSettingRepository } from '../../src/repositories/siteSetting.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import app from '../../src/app.js';

describe('Admin WhatsApp Session Proxy (/api/v1/whatsapp)', () => {
  const adminToken = AuthService.generateToken({
    id: 'admin-uuid-1',
    email: 'admin@catcafe.com',
    role: 'admin',
  });

  const userToken = AuthService.generateToken({
    id: 'user-uuid-1',
    email: 'user@catcafe.com',
    role: 'user',
  });

  const mockAdminAuth = () => {
    UserRepository.findById.mockResolvedValueOnce({
      id: 'admin-uuid-1',
      email: 'admin@catcafe.com',
      role: 'admin',
    });
  };

  let originalUrl;
  let originalSecret;

  beforeEach(() => {
    vi.clearAllMocks();
    originalUrl = env.WA_WEBHOOK.URL;
    originalSecret = env.WA_WEBHOOK.SECRET;
    env.WA_WEBHOOK.URL = 'https://wa.bilikkucing.test/webhook/events';
    env.WA_WEBHOOK.SECRET = 'super-secret-wa-key';
  });

  afterEach(() => {
    env.WA_WEBHOOK.URL = originalUrl;
    env.WA_WEBHOOK.SECRET = originalSecret;
    vi.restoreAllMocks();
  });

  it('enforces 401 without auth and 403 for non-admin users on all 3 routes', async () => {
    for (const [method, path] of [
      ['get', '/api/v1/whatsapp/status'],
      ['post', '/api/v1/whatsapp/reset'],
      ['post', '/api/v1/whatsapp/test'],
    ]) {
      const unauthRes = await request(app)[method](path);
      expect(unauthRes.status).toBe(401);

      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        email: 'user@catcafe.com',
        role: 'user',
      });
      const forbiddenRes = await request(app)[method](path).set('Authorization', `Bearer ${userToken}`);
      expect(forbiddenRes.status).toBe(403);
    }
  });

  it('returns 503 when WA_WEBHOOK_URL is not configured', async () => {
    env.WA_WEBHOOK.URL = '';
    mockAdminAuth();

    const res = await request(app)
      .get('/api/v1/whatsapp/status')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(503);
  });

  it('GET /api/v1/whatsapp/status proxies WA-Service /status with secret header and never leaks secret', async () => {
    mockAdminAuth();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          state: 'qr_ready',
          ready: false,
          has_qr: true,
          qr_data_url: 'data:image/png;base64,abc123',
          connected_number: null,
          pending_queue_count: 0,
          last_error: null,
        },
      }),
    });

    const res = await request(app)
      .get('/api/v1/whatsapp/status')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.state).toBe('qr_ready');
    expect(res.body.data.qr_data_url).toBe('data:image/png;base64,abc123');
    expect(JSON.stringify(res.body)).not.toContain('super-secret-wa-key');
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://wa.bilikkucing.test/status',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ 'x-wa-webhook-secret': 'super-secret-wa-key' }),
      })
    );
  });

  it('POST /api/v1/whatsapp/reset proxies WA-Service /session/reset', async () => {
    mockAdminAuth();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          state: 'initializing',
          ready: false,
          has_qr: false,
          connected_number: null,
        },
      }),
    });

    const res = await request(app)
      .post('/api/v1/whatsapp/reset')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.state).toBe('initializing');
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://wa.bilikkucing.test/session/reset',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ 'x-wa-webhook-secret': 'super-secret-wa-key' }),
      })
    );
  });

  it('POST /api/v1/whatsapp/test falls back to site_settings.whatsapp_number and forwards upstream 503/422 errors', async () => {
    mockAdminAuth();
    SiteSettingRepository.getFirst.mockResolvedValueOnce({ whatsapp_number: '628990819994' });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { message_id: 'wa-msg-1', to: '628990819994@s.whatsapp.net' },
      }),
    });

    const okRes = await request(app)
      .post('/api/v1/whatsapp/test')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.message_id).toBe('wa-msg-1');
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toEqual({
      to: '628990819994',
      message: 'Tes koneksi WhatsApp dari Dashboard Admin Bilik Kucing.',
    });

    // Explicit target & custom message + upstream 503 forwarding
    mockAdminAuth();
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({ success: false, message: 'WhatsApp client belum siap (state: qr_ready)' }),
    });

    const failRes = await request(app)
      .post('/api/v1/whatsapp/test')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ to: '085888768152', message: 'Cek manual' });

    expect(failRes.status).toBe(503);
    expect(failRes.body.message).toContain('qr_ready');
    expect(JSON.parse(fetchSpy.mock.calls[1][1].body)).toEqual({
      to: '085888768152',
      message: 'Cek manual',
    });

    // Upstream 422 forwarding
    mockAdminAuth();
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({ success: false, message: 'Nomor tidak terdaftar di WhatsApp' }),
    });

    const unregRes = await request(app)
      .post('/api/v1/whatsapp/test')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ to: '081200000099' });

    expect(unregRes.status).toBe(422);
    expect(unregRes.body.message).toContain('tidak terdaftar');
  });
});
