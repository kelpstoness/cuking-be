import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UserService } from '../../src/services/user.service.js';
import { UserRepository } from '../../src/repositories/user.repository.js';
import { redis } from '../../src/config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../../src/config/cloudinary.js';
import { AppError } from '../../src/utils/appError.js';

vi.mock('../../src/repositories/user.repository.js');
vi.mock('../../src/config/cloudinary.js', () => ({
  uploadImageBuffer: vi.fn(),
  deleteImageByUrl: vi.fn(),
}));
vi.mock('../../src/config/redis.js', () => ({
  redis: {
    status: 'ready',
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
  },
}));

describe('UserService Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getUserById', () => {
    it('should return user from Redis cache if available', async () => {
      const cachedUser = { id: 1, name: 'Cached User', email: 'cached@example.com' };
      redis.get.mockResolvedValueOnce(JSON.stringify(cachedUser));

      const result = await UserService.getUserById(1);

      expect(redis.get).toHaveBeenCalledWith('user:profile:1');
      expect(UserRepository.findById).not.toHaveBeenCalled();
      expect(result).toEqual(cachedUser);
    });

    it('should query DB and cache to Redis if cache misses', async () => {
      redis.get.mockResolvedValueOnce(null);
      const dbUser = { id: 2, name: 'DB User', email: 'db@example.com' };
      UserRepository.findById.mockResolvedValueOnce(dbUser);

      const result = await UserService.getUserById(2);

      expect(redis.get).toHaveBeenCalledWith('user:profile:2');
      expect(UserRepository.findById).toHaveBeenCalledWith(2);
      expect(redis.set).toHaveBeenCalledWith('user:profile:2', JSON.stringify(dbUser), 'EX', 300);
      expect(result).toEqual(dbUser);
    });

    it('should throw AppError 404 if user not found in DB', async () => {
      redis.get.mockResolvedValueOnce(null);
      UserRepository.findById.mockResolvedValueOnce(null);

      await expect(UserService.getUserById(999)).rejects.toThrow(AppError);
    });
  });

  describe('createUser', () => {
    it('should throw AppError 409 if email already exists', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce({ id: 1, email: 'exists@example.com' });

      await expect(
        UserService.createUser({ name: 'Test', email: 'exists@example.com' })
      ).rejects.toThrow(AppError);
    });

    it('should create and return user if email is new', async () => {
      UserRepository.findByEmail.mockResolvedValueOnce(null);
      const newUser = { id: 5, name: 'New User', email: 'new@example.com' };
      UserRepository.create.mockResolvedValueOnce(newUser);

      const result = await UserService.createUser({ name: 'New User', email: 'new@example.com' });
      expect(result).toEqual(newUser);
    });
  });

  describe('updateAvatar', () => {
    it('should upload avatar to Cloudinary, update DB, delete old avatar, and invalidate cache', async () => {
      const oldAvatar = 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/avatars/old.webp';
      const newAvatar = 'https://res.cloudinary.com/demo/image/upload/v2/cat-cafe/avatars/new.webp';

      UserRepository.findById.mockResolvedValueOnce({
        id: 'uuid-1',
        full_name: 'User One',
        avatar_url: oldAvatar,
      });
      uploadImageBuffer.mockResolvedValueOnce({ url: newAvatar, public_id: 'cat-cafe/avatars/new' });
      UserRepository.update.mockResolvedValueOnce({
        id: 'uuid-1',
        full_name: 'User One',
        avatar_url: newAvatar,
      });

      const fakeBuffer = Buffer.from('fake-image-bytes');
      const result = await UserService.updateAvatar('uuid-1', fakeBuffer);

      expect(uploadImageBuffer).toHaveBeenCalledWith(fakeBuffer, expect.objectContaining({ folder: 'cat-cafe/avatars' }));
      expect(UserRepository.update).toHaveBeenCalledWith('uuid-1', { avatar_url: newAvatar });
      expect(deleteImageByUrl).toHaveBeenCalledWith(oldAvatar);
      expect(redis.del).toHaveBeenCalledWith('user:profile:uuid-1');
      expect(result.avatar_url).toBe(newAvatar);
    });
  });
});

