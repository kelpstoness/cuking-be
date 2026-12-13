import { describe, it, expect, vi, beforeEach } from 'vitest';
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
    ttl: vi.fn().mockResolvedValue(-2),
    scan: vi.fn().mockResolvedValue(['0', []]),
    call: vi.fn().mockResolvedValue([1, 1]),
    quit: vi.fn(),
  },
  checkRedisConnection: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/repositories/user.repository.js');

import { UserRepository } from '../../src/repositories/user.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import {
  clearSecurityLogBuffer,
  logSecurityEvent,
  readSecurityLogs,
  sanitizeUrl,
} from '../../src/utils/securityLogger.js';
import app from '../../src/app.js';

describe('Security Monitoring & IP Tracking Integration Tests (/api/v1/security)', () => {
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
      full_name: 'Admin Bilik Kucing',
      email: 'admin@catcafe.com',
      role: 'admin',
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    clearSecurityLogBuffer();
  });

  it('should sanitize sensitive query keys from URLs before logging', () => {
    const clean = sanitizeUrl('/api/v1/auth/verify?token=secret123&otp=999999&page=1');
    expect(clean).toBe('/api/v1/auth/verify?token=[REDACTED]&otp=[REDACTED]&page=1');
  });

  it('should track SUSPICIOUS_PROBE for .env scanning and XSS query signatures', async () => {
    await request(app).get('/.env').set('X-Forwarded-For', '203.0.113.10');
    await request(app)
      .get('/api/v1/cats?search=%3Cscript%3Ealert(1)%3C%2Fscript%3E')
      .set('X-Forwarded-For', '203.0.113.10');

    const logs = readSecurityLogs({ event: 'SUSPICIOUS_PROBE', ip: '203.0.113.10' });
    expect(logs).toHaveLength(2);
    expect(logs[0].ip).toBe('203.0.113.10');
    expect(logs[0].message).toContain('XSS');
    expect(logs[1].message).toContain('.env');
  });

  it('should log AUTH_FAILED (401) and ACCESS_FORBIDDEN (403) without leaking secrets', async () => {
    // 401 with invalid secret & fake token
    await request(app)
      .get('/api/v1/cats/ai-feed')
      .set('X-Forwarded-For', '198.51.100.7')
      .set('x-ai-webhook-secret', 'super-wrong-secret');

    // 403 when normal user accesses admin security endpoint
    UserRepository.findById.mockResolvedValueOnce({
      id: 'user-uuid-1',
      full_name: 'Normal User',
      email: 'user@catcafe.com',
      role: 'user',
    });
    const forbiddenRes = await request(app)
      .get('/api/v1/security/logs')
      .set('Authorization', `Bearer ${userToken}`)
      .set('X-Forwarded-For', '198.51.100.8');

    expect(forbiddenRes.status).toBe(403);

    const authLogs = readSecurityLogs({ event: 'AUTH_FAILED' });
    expect(authLogs.length).toBeGreaterThanOrEqual(1);
    expect(authLogs[0].ip).toBe('198.51.100.7');
    expect(JSON.stringify(authLogs[0])).not.toContain('super-wrong-secret');

    const forbiddenLogs = readSecurityLogs({ event: 'ACCESS_FORBIDDEN' });
    expect(forbiddenLogs).toHaveLength(1);
    expect(forbiddenLogs[0].ip).toBe('198.51.100.8');
  });

  it('should NOT log AUTH_FAILED when request omits Authorization header, but SHOULD log invalid Bearer token', async () => {
    const missingHeaderRes = await request(app)
      .get('/api/v1/auth/me')
      .set('X-Forwarded-For', '198.51.100.20');
    expect(missingHeaderRes.status).toBe(401);
    expect(readSecurityLogs({ event: 'AUTH_FAILED', ip: '198.51.100.20' })).toHaveLength(0);

    const invalidTokenRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer not.a.valid.jwt')
      .set('X-Forwarded-For', '198.51.100.21');
    expect(invalidTokenRes.status).toBe(401);
    expect(readSecurityLogs({ event: 'AUTH_FAILED', ip: '198.51.100.21' })).toHaveLength(1);
  });

  it('should escalate to error alert once an IP reaches 10 strikes in 15m', async () => {
    const fakeReq = {
      ip: '192.0.2.99',
      method: 'POST',
      originalUrl: '/api/v1/auth/login',
      headers: { 'user-agent': 'BruteBot/1.0' },
    };

    let lastEntry;
    for (let i = 0; i < 10; i += 1) {
      lastEntry = await logSecurityEvent({
        event: 'AUTH_FAILED',
        req: fakeReq,
        status: 401,
        message: 'Invalid email or password',
      });
    }

    expect(lastEntry.strikes_15m).toBe(10);
    expect(lastEntry.level).toBe('error');
    expect(lastEntry.alert).toBe('SUSPECTED_BRUTE_FORCE_OR_ABUSE');
  });

  it('GET /api/v1/security/logs & /summary should return filtered logs and top attacking IPs for Admin', async () => {
    await request(app).get('/.env').set('X-Forwarded-For', '203.0.113.55');
    await request(app).get('/wp-admin').set('X-Forwarded-For', '203.0.113.55');

    mockAdminAuth();
    const logsRes = await request(app)
      .get('/api/v1/security/logs?event=SUSPICIOUS_PROBE&ip=203.0.113.55&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data).toHaveLength(2);
    expect(logsRes.body.data[0].ip).toBe('203.0.113.55');

    mockAdminAuth();
    const sumRes = await request(app)
      .get('/api/v1/security/summary')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(sumRes.status).toBe(200);
    expect(sumRes.body.data.total_events).toBeGreaterThanOrEqual(2);
    expect(sumRes.body.data.event_counts.SUSPICIOUS_PROBE).toBeGreaterThanOrEqual(2);
    expect(sumRes.body.data.top_ips[0]).toMatchObject({
      ip: '203.0.113.55',
      count: 2,
    });
  });
});
