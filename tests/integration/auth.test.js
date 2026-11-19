import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';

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
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    del: vi.fn().mockResolvedValue(1),
    call: vi.fn().mockResolvedValue([1, 1]),
    quit: vi.fn(),
  },
  checkRedisConnection: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/repositories/user.repository.js');

import { UserRepository } from '../../src/repositories/user.repository.js';
import app from '../../src/app.js';
import { AuthService } from '../../src/services/auth.service.js';

describe('Auth Endpoints Integration Tests', () => {
  describe('POST /api/v1/auth/register', () => {
    it('should register a new user successfully and return 201', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce(null);
      const mockCreatedUser = {
        id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        full_name: 'Adopter New',
        email: 'newadopter@example.com',
        role: 'user',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      UserRepository.create.mockResolvedValueOnce(mockCreatedUser);

      const res = await request(app).post('/api/v1/auth/register').send({
        full_name: 'Adopter New',
        email: 'newadopter@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('newadopter@example.com');
      expect(res.body.data).toHaveProperty('token');
    });

    it('should return 422 if input validation fails', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'invalid-email',
        password: '123', // < 6 chars
      });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body).toHaveProperty('errors');
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('should login and return 200 with JWT token for valid credentials', async () => {
      const hashedPassword = await bcrypt.hash('secretPass123', 10);
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        full_name: 'Adopter Login',
        email: 'login@example.com',
        password_hash: hashedPassword,
        role: 'user',
      });

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'login@example.com',
        password: 'secretPass123',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('token');
      expect(res.body.data.user.email).toBe('login@example.com');
    });

    it('should return 401 if credentials are invalid', async () => {
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce(null);

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'notfound@example.com',
        password: 'wrongPassword',
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/auth/google', () => {
    it('should return 422 if id_token is missing', async () => {
      const res = await request(app).post('/api/v1/auth/google').send({});

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
    });

    it('should return 200 and token on valid google id_token', async () => {
      vi.spyOn(AuthService, 'loginWithGoogle').mockResolvedValueOnce({
        user: {
          id: 'google-user-uuid',
          full_name: 'Google Cat Lover',
          email: 'catlover@gmail.com',
          role: 'user',
        },
        token: 'mocked-google-jwt-token',
        is_new_user: true,
      });

      const res = await request(app).post('/api/v1/auth/google').send({
        id_token: 'fake-google-id-token',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.role).toBe('user');
      expect(res.body.data).toHaveProperty('token');
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('should return 401 if Authorization header is missing', async () => {
      const res = await request(app).get('/api/v1/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should return 200 and profile if valid Bearer token provided', async () => {
      const token = AuthService.generateToken({
        id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        email: 'me@example.com',
        role: 'user',
      });

      UserRepository.findById.mockResolvedValueOnce({
        id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        full_name: 'Current User',
        email: 'me@example.com',
        role: 'user',
      });

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.email).toBe('me@example.com');
    });
  });

  describe('RBAC on /api/v1/users', () => {
    it('should return 403 when a normal user tries to access admin-only GET /api/v1/users', async () => {
      const userToken = AuthService.generateToken({
        id: 'normal-user-uuid',
        email: 'user@example.com',
        role: 'user',
      });

      UserRepository.findById.mockResolvedValueOnce({
        id: 'normal-user-uuid',
        full_name: 'Normal User',
        email: 'user@example.com',
        role: 'user',
      });

      const res = await request(app)
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });
  });
});
