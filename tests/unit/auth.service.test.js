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

    it('should hash password, save user, and return token', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce(null);
      const createdUser = {
        id: 'uuid-123',
        full_name: 'Cat Lover',
        email: 'cat@example.com',
        role: 'user',
      };
      UserRepository.create.mockResolvedValueOnce(createdUser);

      const result = await AuthService.register({
        full_name: 'Cat Lover',
        email: 'cat@example.com',
        password: 'password123',
      });

      expect(UserRepository.create).toHaveBeenCalled();
      expect(result.user).toEqual(createdUser);
      expect(typeof result.token).toBe('string');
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
      });

      await expect(
        AuthService.login('user@example.com', 'wrongPassword')
      ).rejects.toThrow(AppError);
    });

    it('should return user without password_hash and a valid token upon valid credentials', async () => {
      const hashedPassword = await bcrypt.hash('secretPass123', 10);
      UserRepository.findByEmailWithPassword.mockResolvedValueOnce({
        id: 'uuid-1',
        full_name: 'User One',
        email: 'user@example.com',
        password_hash: hashedPassword,
        role: 'user',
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
      };
      UserRepository.findByEmail.mockResolvedValueOnce(existingUser);

      const result = await AuthService.loginWithGoogle('valid_google_token');

      expect(UserRepository.create).not.toHaveBeenCalled();
      expect(result.is_new_user).toBe(false);
      expect(result.user.id).toBe('uuid-existing');
    });
  });

  describe('changePassword', () => {
    it('should throw 400 if current password is incorrect', async () => {
      const hashedPassword = await bcrypt.hash('currentPassword', 10);
      UserRepository.findByIdWithPassword.mockResolvedValueOnce({
        id: 'uuid-1',
        password_hash: hashedPassword,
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
      });
      UserRepository.updatePassword.mockResolvedValueOnce(1);

      const result = await AuthService.changePassword('uuid-1', 'currentPassword', 'brandNewPass123');

      expect(UserRepository.updatePassword).toHaveBeenCalled();
      expect(result).toBe(true);
    });
  });
});
