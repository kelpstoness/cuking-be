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
    scan: vi.fn().mockResolvedValue(['0', []]),
    call: vi.fn().mockResolvedValue([1, 1]),
    quit: vi.fn(),
  },
  checkRedisConnection: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/repositories/user.repository.js');
vi.mock('../../src/config/cloudinary.js', () => ({
  uploadImageBuffer: vi.fn().mockResolvedValue({
    url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/avatars/test.webp',
    public_id: 'cat-cafe/avatars/test',
  }),
  deleteImageByUrl: vi.fn().mockResolvedValue(true),
}));

import { UserRepository } from '../../src/repositories/user.repository.js';
import app from '../../src/app.js';
import { AuthService } from '../../src/services/auth.service.js';

describe('Auth Endpoints Integration Tests', () => {
  describe('POST /api/v1/auth/register', () => {
    it('should register a new user without issuing tokens until email is verified', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce(null);
      const mockCreatedUser = {
        id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        full_name: 'Adopter New',
        email: 'newadopter@example.com',
        role: 'user',
        is_email_verified: false,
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
      expect(res.body.data.requires_verification).toBe(true);
      expect(res.body.data).not.toHaveProperty('token');
      expect(res.headers['set-cookie']).toBeUndefined();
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
    it('should login and return 200 with JWT token for verified user with valid credentials', async () => {
      const hashedPassword = await bcrypt.hash('secretPass123', 10);
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        full_name: 'Adopter Login',
        email: 'login@example.com',
        password_hash: hashedPassword,
        role: 'user',
        is_email_verified: true,
      });

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'login@example.com',
        password: 'secretPass123',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('token');
      expect(res.body.data).not.toHaveProperty('refreshToken');
      expect(res.body.data.user.email).toBe('login@example.com');
      const setCookie = res.headers['set-cookie'];
      expect(setCookie).toBeDefined();
      expect(setCookie[0]).toContain('refresh_token=');
      expect(setCookie[0]).toContain('HttpOnly');
    });

    it('should return 403 if user email is not verified yet', async () => {
      const hashedPassword = await bcrypt.hash('secretPass123', 10);
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: 'unverified-uuid',
        full_name: 'Unverified Adopter',
        email: 'unverified@example.com',
        password_hash: hashedPassword,
        role: 'user',
        is_email_verified: false,
      });

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'unverified@example.com',
        password: 'secretPass123',
      });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.headers['set-cookie']).toBeUndefined();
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

    it('should normalize mixed-case email on login and forgot-password', async () => {
      const hashedPassword = await bcrypt.hash('secretPass123', 10);
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        full_name: 'Adopter Login',
        email: 'login@example.com',
        password_hash: hashedPassword,
        role: 'user',
        is_email_verified: true,
      });

      const loginRes = await request(app).post('/api/v1/auth/login').send({
        email: '  Login@Example.COM  ',
        password: 'secretPass123',
      });

      expect(loginRes.status).toBe(200);
      expect(UserRepository.findByEmailWithPassword).toHaveBeenCalledWith('login@example.com');

      UserRepository.findByEmailWithPassword.mockResolvedValueOnce(null);
      const forgotRes = await request(app).post('/api/v1/auth/forgot-password').send({
        email: '  User@Example.COM ',
      });

      expect(forgotRes.status).toBe(200);
      expect(UserRepository.findByEmailWithPassword).toHaveBeenLastCalledWith('user@example.com');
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
        refreshToken: 'mocked-google-refresh-token',
        is_new_user: true,
      });

      const res = await request(app).post('/api/v1/auth/google').send({
        id_token: 'fake-google-id-token',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.role).toBe('user');
      expect(res.body.data).toHaveProperty('token');
      expect(res.headers['set-cookie'][0]).toContain('refresh_token=');
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('should return 401 when refresh_token cookie is missing', async () => {
      const res = await request(app).post('/api/v1/auth/refresh');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should rotate refresh_token cookie and return a new access token', async () => {
      vi.spyOn(AuthService, 'refreshAccessToken').mockResolvedValueOnce({
        user: {
          id: 'refresh-user-uuid',
          full_name: 'Refreshed User',
          email: 'refresh@example.com',
          role: 'user',
        },
        token: 'new-access-jwt-token',
        refreshToken: 'new-rotated-refresh-token',
      });

      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', ['refresh_token=old-valid-refresh-token']);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBe('new-access-jwt-token');
      expect(res.headers['set-cookie'][0]).toContain('refresh_token=new-rotated-refresh-token');
      expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
    });
  });

  describe('POST /api/v1/auth/verify-email & /reset-password (OTP)', () => {
    it('should return 422 when OTP is not a 6-digit number', async () => {
      const res = await request(app).post('/api/v1/auth/verify-email').send({
        email: 'user@example.com',
        otp: '12ab',
      });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
    });

    it('should return 200 when email verification OTP is valid', async () => {
      vi.spyOn(AuthService, 'verifyEmail').mockResolvedValueOnce({
        id: 'verified-user-uuid',
        full_name: 'Verified User',
        email: 'user@example.com',
        is_email_verified: true,
      });

      const res = await request(app).post('/api/v1/auth/verify-email').send({
        email: 'user@example.com',
        otp: '123456',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.is_email_verified).toBe(true);
    });

    it('should return 200 when reset password OTP is valid', async () => {
      vi.spyOn(AuthService, 'resetPassword').mockResolvedValueOnce(true);

      const res = await request(app).post('/api/v1/auth/reset-password').send({
        email: 'user@example.com',
        otp: '654321',
        new_password: 'newStrongPassword123',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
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

  describe('PUT /api/v1/users/me/avatar', () => {
    const validToken = AuthService.generateToken({
      id: 'avatar-user-uuid',
      email: 'avatar@example.com',
      role: 'user',
    });

    it('should return 400 when no avatar file is attached', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'avatar-user-uuid',
        full_name: 'Avatar User',
        email: 'avatar@example.com',
        role: 'user',
      });

      const res = await request(app)
        .put('/api/v1/users/me/avatar')
        .set('Authorization', `Bearer ${validToken}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should return 400 when an unsupported file type is uploaded', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'avatar-user-uuid',
        full_name: 'Avatar User',
        email: 'avatar@example.com',
        role: 'user',
      });

      const res = await request(app)
        .put('/api/v1/users/me/avatar')
        .set('Authorization', `Bearer ${validToken}`)
        .attach('avatar', Buffer.from('plain text'), {
          filename: 'note.txt',
          contentType: 'text/plain',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should upload avatar and return 200 with updated user profile', async () => {
      const mockUser = {
        id: 'avatar-user-uuid',
        full_name: 'Avatar User',
        email: 'avatar@example.com',
        role: 'user',
        avatar_url: null,
      };
      // Called once by authenticate middleware, once by UserService.updateAvatar
      UserRepository.findById.mockResolvedValueOnce(mockUser).mockResolvedValueOnce(mockUser);
      UserRepository.update.mockResolvedValueOnce({
        ...mockUser,
        avatar_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/avatars/test.webp',
      });

      const res = await request(app)
        .put('/api/v1/users/me/avatar')
        .set('Authorization', `Bearer ${validToken}`)
        .attach('avatar', Buffer.from('fake-png-content'), {
          filename: 'avatar.png',
          contentType: 'image/png',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.avatar_url).toBe(
        'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/avatars/test.webp'
      );
    });
  });

  describe('POST /api/v1/auth/set-password & /google/link', () => {
    const authUserId = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
    const userToken = AuthService.generateToken({
      id: authUserId,
      email: 'googleonly@gmail.com',
      role: 'user',
    });

    it('POST /api/v1/auth/set-password should set initial password for authenticated user', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: authUserId,
        full_name: 'Google User',
        email: 'googleonly@gmail.com',
        role: 'user',
      });
      vi.spyOn(AuthService, 'setPassword').mockResolvedValueOnce(true);

      const res = await request(app)
        .post('/api/v1/auth/set-password')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ new_password: 'newLocalPassword123' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(AuthService.setPassword).toHaveBeenCalledWith(authUserId, 'newLocalPassword123');
    });

    it('POST /api/v1/auth/google/link should link Google account and return updated profile', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: authUserId,
        full_name: 'Email User',
        email: 'user@example.com',
        role: 'user',
      });
      vi.spyOn(AuthService, 'linkGoogleAccount').mockResolvedValueOnce({
        id: authUserId,
        email: 'user@example.com',
        google_email: 'user.gmail@gmail.com',
        has_password: true,
        is_google_linked: true,
      });

      const res = await request(app)
        .post('/api/v1/auth/google/link')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ id_token: 'mock-google-id-token' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.is_google_linked).toBe(true);
      expect(res.body.data.google_email).toBe('user.gmail@gmail.com');
    });
  });
});
