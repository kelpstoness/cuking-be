import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import { AuthService, googleClient } from '../../src/services/auth.service.js';
import { UserRepository } from '../../src/repositories/user.repository.js';
import { redis } from '../../src/config/redis.js';
import { AppError } from '../../src/utils/appError.js';

vi.mock('../../src/repositories/user.repository.js');
vi.mock('../../src/config/redis.js', () => ({
  redis: {
    status: 'ready',
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    ttl: vi.fn().mockResolvedValue(-2),
    scan: vi.fn().mockResolvedValue(['0', []]),
  },
}));

describe('AuthService Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('register', () => {
    it('should throw 409 if email is already taken', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce({ id: 'uuid-1', email: 'taken@example.com' });

      await expect(
        AuthService.register({
          full_name: 'Test',
          email: 'taken@example.com',
          password: 'password123',
        })
      ).rejects.toThrow(AppError);
    });

    it('should hash password, save unverified user, send OTP, and NOT return tokens', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce(null);
      const createdUser = {
        id: 'uuid-123',
        full_name: 'Cat Lover',
        email: 'cat@example.com',
        role: 'user',
        is_email_verified: false,
      };
      UserRepository.create.mockResolvedValueOnce(createdUser);

      const result = await AuthService.register({
        full_name: 'Cat Lover',
        email: 'cat@example.com',
        password: 'password123',
      });

      expect(UserRepository.create).toHaveBeenCalled();
      expect(result.user).toEqual(createdUser);
      expect(result.requires_verification).toBe(true);
      expect(result).not.toHaveProperty('token');
      expect(result).not.toHaveProperty('refreshToken');
    });
  });

  describe('login', () => {
    it('should throw 401 if user email is not found', async () => {
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce(null);

      await expect(
        AuthService.login('notfound@example.com', 'password123')
      ).rejects.toThrow(AppError);
    });

    it('should throw 401 if password does not match', async () => {
      const hashedPassword = await bcrypt.hash('correctPassword', 10);
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: 'uuid-1',
        email: 'user@example.com',
        password_hash: hashedPassword,
        role: 'user',
        is_email_verified: true,
      });

      await expect(
        AuthService.login('user@example.com', 'wrongPassword')
      ).rejects.toThrow(AppError);
    });

    it('should throw 403 if email is not verified yet', async () => {
      const hashedPassword = await bcrypt.hash('secretPass123', 10);
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: 'uuid-unverified',
        full_name: 'Unverified User',
        email: 'unverified@example.com',
        password_hash: hashedPassword,
        role: 'user',
        is_email_verified: false,
      });

      await expect(
        AuthService.login('unverified@example.com', 'secretPass123')
      ).rejects.toThrow(/not verified/i);
    });

    it('should return user without password_hash and a valid token upon valid credentials', async () => {
      const hashedPassword = await bcrypt.hash('secretPass123', 10);
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: 'uuid-1',
        full_name: 'User One',
        email: 'user@example.com',
        password_hash: hashedPassword,
        role: 'user',
        is_email_verified: true,
      });

      const result = await AuthService.login('user@example.com', 'secretPass123');

      expect(result.user).not.toHaveProperty('password_hash');
      expect(result.user.email).toBe('user@example.com');
      expect(typeof result.token).toBe('string');
    });
  });

  describe('loginWithGoogle', () => {
    it('should throw 401 if Google token verification fails', async () => {
      vi.spyOn(googleClient, 'verifyIdToken').mockRejectedValueOnce(new Error('Invalid token'));

      await expect(AuthService.loginWithGoogle('invalid_token')).rejects.toThrow(AppError);
    });

    it('should throw 401 if Google payload email is explicitly unverified', async () => {
      vi.spyOn(googleClient, 'verifyIdToken').mockResolvedValueOnce({
        getPayload: () => ({
          email: 'unverified@gmail.com',
          email_verified: false,
        }),
      });

      await expect(AuthService.loginWithGoogle('unverified_token')).rejects.toMatchObject({
        statusCode: 401,
      });
    });

    it('should auto-register new user with role user when email not found', async () => {
      vi.spyOn(googleClient, 'verifyIdToken').mockResolvedValueOnce({
        getPayload: () => ({
          email: 'googleuser@gmail.com',
          name: 'Google User',
          picture: 'https://example.com/avatar.jpg',
        }),
      });

      UserRepository.findByEmail.mockResolvedValueOnce(null);
      const newUser = {
        id: 'uuid-google-1',
        full_name: 'Google User',
        email: 'googleuser@gmail.com',
        role: 'user',
        avatar_url: 'https://example.com/avatar.jpg',
      };
      UserRepository.create.mockResolvedValueOnce(newUser);

      const result = await AuthService.loginWithGoogle('valid_google_token');

      expect(UserRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'googleuser@gmail.com',
          role: 'user',
        })
      );
      expect(result.is_new_user).toBe(true);
      expect(result.user.email).toBe('googleuser@gmail.com');
      expect(typeof result.token).toBe('string');
    });

    it('should log in existing user without creating a new record', async () => {
      vi.spyOn(googleClient, 'verifyIdToken').mockResolvedValueOnce({
        getPayload: () => ({
          email: 'existing@gmail.com',
          name: 'Existing User',
          picture: 'https://example.com/avatar.jpg',
        }),
      });

      const existingUser = {
        id: 'uuid-existing',
        full_name: 'Existing User',
        email: 'existing@gmail.com',
        role: 'user',
        avatar_url: 'https://example.com/avatar.jpg',
        is_email_verified: true,
      };
      UserRepository.findByEmail.mockResolvedValueOnce(existingUser);

      const result = await AuthService.loginWithGoogle('valid_google_token');

      expect(UserRepository.create).not.toHaveBeenCalled();
      expect(result.is_new_user).toBe(false);
      expect(result.user.id).toBe('uuid-existing');
    });
  });

  describe('changePassword', () => {
    it('should throw 403 if email is not verified', async () => {
      const hashedPassword = await bcrypt.hash('currentPassword', 10);
      UserRepository.findByIdWithPassword.mockResolvedValueOnce({
        id: 'uuid-1',
        password_hash: hashedPassword,
        is_email_verified: false,
      });

      await expect(
        AuthService.changePassword('uuid-1', 'currentPassword', 'newPass123')
      ).rejects.toThrow(/verify your email/i);
    });

    it('should throw 400 if current password is incorrect', async () => {
      const hashedPassword = await bcrypt.hash('currentPassword', 10);
      UserRepository.findByIdWithPassword.mockResolvedValueOnce({
        id: 'uuid-1',
        password_hash: hashedPassword,
        is_email_verified: true,
      });

      await expect(
        AuthService.changePassword('uuid-1', 'wrongCurrent', 'newPass123')
      ).rejects.toThrow(AppError);
    });

    it('should update password hash in repository when old password is correct', async () => {
      const hashedPassword = await bcrypt.hash('currentPassword', 10);
      UserRepository.findByIdWithPassword.mockResolvedValueOnce({
        id: 'uuid-1',
        password_hash: hashedPassword,
        is_email_verified: true,
      });
      UserRepository.updatePassword.mockResolvedValueOnce(1);

      const result = await AuthService.changePassword('uuid-1', 'currentPassword', 'brandNewPass123');

      expect(UserRepository.updatePassword).toHaveBeenCalled();
      expect(result).toBe(true);
    });
  });

  describe('OTP Email Verification & Password Reset', () => {
    it('verifyEmail should mark user verified when OTP matches Redis', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce({
        id: 'uuid-v1',
        email: 'unverified@example.com',
        is_email_verified: false,
      });
      redis.get.mockResolvedValueOnce('123456');
      UserRepository.update.mockResolvedValueOnce({
        id: 'uuid-v1',
        email: 'unverified@example.com',
        is_email_verified: true,
      });

      const updated = await AuthService.verifyEmail('unverified@example.com', '123456');

      expect(UserRepository.update).toHaveBeenCalledWith('uuid-v1', { is_email_verified: true });
      expect(redis.del).toHaveBeenCalledWith('otp:verify:unverified@example.com');
      expect(updated.is_email_verified).toBe(true);
    });

    it('verifyEmail should throw 400 when OTP is invalid or expired', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce({
        id: 'uuid-v1',
        email: 'unverified@example.com',
        is_email_verified: false,
      });
      redis.get.mockResolvedValueOnce('654321');

      await expect(AuthService.verifyEmail('unverified@example.com', '000000')).rejects.toThrow(
        /Invalid or expired OTP/i
      );
    });

    it('verifyEmail should invalidate OTP after 5 failed attempts', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce({
        id: 'uuid-v1',
        email: 'unverified@example.com',
        is_email_verified: false,
      });
      redis.get.mockResolvedValueOnce('654321').mockResolvedValueOnce('4');

      await expect(AuthService.verifyEmail('unverified@example.com', '000000')).rejects.toThrow(
        /Too many failed OTP attempts/i
      );
      expect(redis.del).toHaveBeenCalledWith('otp:verify:unverified@example.com');
      expect(redis.del).toHaveBeenCalledWith('otp:attempts:verify:unverified@example.com');
    });

    it('forgotPassword should throw 403 if email is not verified yet', async () => {
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: 'uuid-f1',
        email: 'unverified@example.com',
        password_hash: 'hashed',
        is_email_verified: false,
      });

      await expect(AuthService.forgotPassword('unverified@example.com')).rejects.toThrow(
        /verify your email/i
      );
    });

    it('resetPassword should update password and delete OTP when valid', async () => {
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: 'uuid-r1',
        email: 'verified@example.com',
        password_hash: 'old_hash',
        is_email_verified: true,
      });
      redis.get.mockResolvedValueOnce('987654');
      UserRepository.updatePassword.mockResolvedValueOnce(1);

      const res = await AuthService.resetPassword('verified@example.com', '987654', 'newSecret123');

      expect(UserRepository.updatePassword).toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith('otp:reset:verified@example.com');
      expect(res).toBe(true);
    });

    it('resendVerificationOtp should throw 429 with retry_after_seconds during 60s cooldown', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce({
        id: 'uuid-c1',
        full_name: 'Nadia',
        email: 'nadia@example.com',
        is_email_verified: false,
      });
      redis.ttl.mockResolvedValueOnce(42);

      await expect(AuthService.resendVerificationOtp('nadia@example.com')).rejects.toMatchObject({
        statusCode: 429,
        errors: { retry_after_seconds: 42 },
      });
    });

    it('resendVerificationOtp should send OTP and set 60s cooldown when cooldown has expired', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce({
        id: 'uuid-c1',
        full_name: 'Nadia',
        email: 'nadia@example.com',
        is_email_verified: false,
      });
      redis.ttl.mockResolvedValueOnce(-2);

      const res = await AuthService.resendVerificationOtp('nadia@example.com');

      expect(res).toBe(true);
      expect(redis.set).toHaveBeenCalledWith('otp:cooldown:verify:nadia@example.com', '1', 'EX', 60);
    });
  });

  describe('refreshAccessToken (Rotation & Reuse Detection)', () => {
    it('should throw 401 if refresh token is missing', async () => {
      await expect(AuthService.refreshAccessToken(undefined)).rejects.toThrow(AppError);
    });

    it('should rotate refresh token and issue new access token when valid', async () => {
      const initialRefresh = await AuthService.generateRefreshToken('uuid-rot-1');
      redis.get.mockResolvedValueOnce('valid');
      UserRepository.findById.mockResolvedValueOnce({
        id: 'uuid-rot-1',
        full_name: 'Rot User',
        email: 'rot@example.com',
        role: 'user',
      });

      const result = await AuthService.refreshAccessToken(initialRefresh);

      expect(redis.del).toHaveBeenCalledTimes(1); // Old token consumed
      expect(redis.set).toHaveBeenCalledTimes(2); // Initial + rotated token stored
      expect(typeof result.token).toBe('string');
      expect(typeof result.refreshToken).toBe('string');
      expect(result.refreshToken).not.toBe(initialRefresh);
    });

    it('should detect refresh token reuse and revoke all user sessions', async () => {
      const stolenRefresh = await AuthService.generateRefreshToken('uuid-reuse-1');
      // Simulate token already consumed (missing in Redis)
      redis.get.mockResolvedValueOnce(null);
      redis.scan.mockResolvedValueOnce(['0', ['rt:uuid-reuse-1:other-device-jti']]);

      await expect(AuthService.refreshAccessToken(stolenRefresh)).rejects.toThrow(
        /reuse detected/i
      );

      expect(redis.scan).toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith('rt:uuid-reuse-1:other-device-jti');
    });
  });
});
