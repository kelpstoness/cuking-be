import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

vi.mock('../../src/config/redis.js', () => ({
  redis: {
    status: 'ready',
    call: vi.fn().mockResolvedValue([1, 1]),
    quit: vi.fn(),
  },
  checkRedisConnection: vi.fn().mockResolvedValue(true),
}));

import { env } from '../../src/config/env.js';
import {
  createRateLimiter,
  globalKeyGenerator,
  authAccountKeyGenerator,
  getNormalizedIp,
} from '../../src/middlewares/rateLimiter.middleware.js';

const buildTestApp = () => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  const globalTestLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 2,
    prefix: 'test:global:',
    keyGenerator: globalKeyGenerator,
  });

  const authTestLimiter = [
    createRateLimiter({
      windowMs: 60_000,
      max: 2,
      prefix: 'test:auth:acct:',
      keyGenerator: authAccountKeyGenerator,
      skipSuccessfulRequests: true,
    }),
    createRateLimiter({
      windowMs: 60_000,
      max: 4,
      prefix: 'test:auth:ip:',
      keyGenerator: getNormalizedIp,
      skipSuccessfulRequests: true,
    }),
  ];

  const otpTestLimiter = [
    createRateLimiter({
      windowMs: 60_000,
      max: 2,
      prefix: 'test:otp:acct:',
      keyGenerator: authAccountKeyGenerator,
      skipSuccessfulRequests: false,
    }),
    createRateLimiter({
      windowMs: 60_000,
      max: 4,
      prefix: 'test:otp:ip:',
      keyGenerator: getNormalizedIp,
      skipSuccessfulRequests: false,
    }),
  ];

  app.get('/global', globalTestLimiter, (req, res) => res.status(200).json({ ok: true }));

  app.post('/login', authTestLimiter, (req, res) => {
    if (req.body?.fail) {
      return res.status(401).json({ ok: false });
    }
    return res.status(200).json({ ok: true });
  });

  app.post('/forgot-password', otpTestLimiter, (req, res) => res.status(200).json({ ok: true }));

  return app;
};

describe('Rate Limiter Shared-Network Strategy Unit Tests', () => {
  let tokenUserA;
  let tokenUserB;

  beforeEach(() => {
    vi.clearAllMocks();
    tokenUserA = jwt.sign({ id: 'user-a' }, env.JWT.SECRET, { expiresIn: '5m' });
    tokenUserB = jwt.sign({ id: 'user-b' }, env.JWT.SECRET, { expiresIn: '5m' });
  });

  it('isolates authenticated users sharing the same IP via globalKeyGenerator', async () => {
    const app = buildTestApp();
    const sharedIp = '182.8.5.8';

    await request(app)
      .get('/global')
      .set('X-Forwarded-For', sharedIp)
      .set('Authorization', `Bearer ${tokenUserA}`)
      .expect(200);
    await request(app)
      .get('/global')
      .set('X-Forwarded-For', sharedIp)
      .set('Authorization', `Bearer ${tokenUserA}`)
      .expect(200);
    await request(app)
      .get('/global')
      .set('X-Forwarded-For', sharedIp)
      .set('Authorization', `Bearer ${tokenUserA}`)
      .expect(429);

    // User B on the exact same Wi-Fi IP has their own quota
    await request(app)
      .get('/global')
      .set('X-Forwarded-For', sharedIp)
      .set('Authorization', `Bearer ${tokenUserB}`)
      .expect(200);
  });

  it('falls back to IP bucket for forged/invalid Bearer tokens', async () => {
    const app = buildTestApp();
    const sharedIp = '182.8.5.9';

    await request(app)
      .get('/global')
      .set('X-Forwarded-For', sharedIp)
      .set('Authorization', 'Bearer forged.token.one')
      .expect(200);
    await request(app)
      .get('/global')
      .set('X-Forwarded-For', sharedIp)
      .set('Authorization', 'Bearer forged.token.two')
      .expect(200);
    await request(app)
      .get('/global')
      .set('X-Forwarded-For', sharedIp)
      .set('Authorization', 'Bearer forged.token.three')
      .expect(429);
  });

  it('isolates brute-force failures by (IP + email) without blocking other users on the same Wi-Fi', async () => {
    const app = buildTestApp();
    const sharedIp = '182.8.5.10';

    await request(app)
      .post('/login')
      .set('X-Forwarded-For', sharedIp)
      .send({ email: 'Alice@Example.com', fail: true })
      .expect(401);
    await request(app)
      .post('/login')
      .set('X-Forwarded-For', sharedIp)
      .send({ email: 'alice@example.com', fail: true })
      .expect(401);
    await request(app)
      .post('/login')
      .set('X-Forwarded-For', sharedIp)
      .send({ email: 'alice@example.com', fail: true })
      .expect(429);

    // Bob on the same Wi-Fi IP is unaffected
    await request(app)
      .post('/login')
      .set('X-Forwarded-For', sharedIp)
      .send({ email: 'bob@example.com', fail: false })
      .expect(200);
  });

  it('does not penalize successful 200 logins under skipSuccessfulRequests: true', async () => {
    const app = buildTestApp();
    const sharedIp = '182.8.5.11';

    for (let i = 0; i < 5; i += 1) {
      await request(app)
        .post('/login')
        .set('X-Forwarded-For', sharedIp)
        .send({ email: 'valid@example.com', fail: false })
        .expect(200);
    }
  });

  it('enforces the per-IP safety ceiling against password spraying across distinct emails', async () => {
    const app = buildTestApp();
    const sharedIp = '182.8.5.12';

    const emails = ['u1@x.com', 'u2@x.com', 'u3@x.com', 'u4@x.com'];
    for (const email of emails) {
      await request(app)
        .post('/login')
        .set('X-Forwarded-For', sharedIp)
        .send({ email, fail: true })
        .expect(401);
    }

    // 5th failed attempt on a fresh email hits the per-IP ceiling (max: 4)
    await request(app)
      .post('/login')
      .set('X-Forwarded-For', sharedIp)
      .send({ email: 'u5@x.com', fail: true })
      .expect(429);
  });

  it('counts 200 OK responses on OTP email routes to prevent SMTP bombing while isolating accounts', async () => {
    const app = buildTestApp();
    const sharedIp = '182.8.5.13';

    await request(app)
      .post('/forgot-password')
      .set('X-Forwarded-For', sharedIp)
      .send({ email: 'alice@example.com' })
      .expect(200);
    await request(app)
      .post('/forgot-password')
      .set('X-Forwarded-For', sharedIp)
      .send({ email: 'alice@example.com' })
      .expect(200);
    await request(app)
      .post('/forgot-password')
      .set('X-Forwarded-For', sharedIp)
      .send({ email: 'alice@example.com' })
      .expect(429);

    // Different email on the same Wi-Fi IP still succeeds
    await request(app)
      .post('/forgot-password')
      .set('X-Forwarded-For', sharedIp)
      .send({ email: 'bob@example.com' })
      .expect(200);
  });
});
