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
vi.mock('../../src/repositories/dashboard.repository.js');

import { UserRepository } from '../../src/repositories/user.repository.js';
import { DashboardRepository } from '../../src/repositories/dashboard.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import app from '../../src/app.js';

describe('Users Admin Lock (IDOR Fix) & Admin Dashboard Summary Integration Tests', () => {
  const adminId = '99999999-9999-4999-8999-999999999999';
  const targetUserId = '11111111-1111-4111-8111-111111111111';

  const adminToken = AuthService.generateToken({
    id: adminId,
    email: 'admin@catcafe.com',
    role: 'admin',
  });

  const userToken = AuthService.generateToken({
    id: targetUserId,
    email: 'user@catcafe.com',
    role: 'user',
  });

  const mockAdminAuth = () => {
    UserRepository.findById.mockResolvedValueOnce({
      id: adminId,
      full_name: 'Admin Bilik Kucing',
      email: 'admin@catcafe.com',
      role: 'admin',
    });
  };

  const mockUserAuth = () => {
    UserRepository.findById.mockResolvedValueOnce({
      id: targetUserId,
      full_name: 'Normal User',
      email: 'user@catcafe.com',
      role: 'user',
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('P1.1 — /api/v1/users/:id Admin-Only Access', () => {
    it('GET & PUT /api/v1/users/:id should return 403 for non-admin user and 200 for Admin', async () => {
      mockUserAuth();
      const getForbidden = await request(app)
        .get(`/api/v1/users/${targetUserId}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(getForbidden.status).toBe(403);

      mockUserAuth();
      const putForbidden = await request(app)
        .put(`/api/v1/users/${targetUserId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ full_name: 'Hacked Role', role: 'admin' });
      expect(putForbidden.status).toBe(403);

      mockAdminAuth();
      UserRepository.findById.mockResolvedValueOnce({
        id: targetUserId,
        full_name: 'Normal User',
        email: 'user@catcafe.com',
        role: 'user',
      });
      const getOk = await request(app)
        .get(`/api/v1/users/${targetUserId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(getOk.status).toBe(200);
      expect(getOk.body.data.id).toBe(targetUserId);

      mockAdminAuth();
      UserRepository.findById.mockResolvedValueOnce({
        id: targetUserId,
        full_name: 'Normal User',
        email: 'user@catcafe.com',
        role: 'user',
      });
      UserRepository.update.mockResolvedValueOnce({
        id: targetUserId,
        full_name: 'Updated By Admin',
        email: 'user@catcafe.com',
        role: 'user',
      });
      const putOk = await request(app)
        .put(`/api/v1/users/${targetUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ full_name: 'Updated By Admin' });
      expect(putOk.status).toBe(200);
      expect(putOk.body.data.full_name).toBe('Updated By Admin');
    });
  });

  describe('P2.4 — GET /api/v1/dashboard/summary', () => {
    it('should return 403 for non-admin user and 200 with KPI summary for Admin', async () => {
      mockUserAuth();
      const forbiddenRes = await request(app)
        .get('/api/v1/dashboard/summary')
        .set('Authorization', `Bearer ${userToken}`);
      expect(forbiddenRes.status).toBe(403);

      const sampleSummary = {
        cats: { total: 6, available: 4, in_process: 1, adopted: 0, unavailable: 1 },
        adoptions: {
          total_tickets: 3,
          pending_wa: 1,
          scheduled: 1,
          interview_done: 0,
          approved: 1,
          red_flag_active: 1,
        },
        reservations: { total: 5, pending: 2, confirmed: 2, today: 1 },
        feedbacks: { total: 10, average_rating: 4.7, positive: 8, neutral: 1, negative: 1 },
        users: { total: 12, verified: 10, admins: 2 },
      };

      mockAdminAuth();
      DashboardRepository.getSummary.mockResolvedValueOnce(sampleSummary);
      const okRes = await request(app)
        .get('/api/v1/dashboard/summary')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(okRes.status).toBe(200);
      expect(okRes.body.data).toEqual(sampleSummary);
    });
  });
});
