import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ShelterService } from '../../src/services/shelter.service.js';
import { ShelterRepository } from '../../src/repositories/shelter.repository.js';
import { redis } from '../../src/config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../../src/config/cloudinary.js';
import { AppError } from '../../src/utils/appError.js';

vi.mock('../../src/repositories/shelter.repository.js');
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

describe('ShelterService Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getShelterById', () => {
    it('should return shelter from Redis cache on cache hit', async () => {
      const cached = {
        id: 'shelter-uuid-1',
        name: 'Rumah Singgah Kucing',
        photo_urls: [],
        is_active: true,
      };
      redis.get.mockResolvedValueOnce(JSON.stringify(cached));

      const result = await ShelterService.getShelterById('shelter-uuid-1');

      expect(redis.get).toHaveBeenCalledWith('shelter:detail:shelter-uuid-1');
      expect(ShelterRepository.findById).not.toHaveBeenCalled();
      expect(result).toEqual(cached);
    });

    it('should query DB and store in Redis on cache miss', async () => {
      redis.get.mockResolvedValueOnce(null);
      const dbShelter = {
        id: 'shelter-uuid-2',
        name: 'PawFriends Rescue',
        photo_urls: [],
        is_active: true,
      };
      ShelterRepository.findById.mockResolvedValueOnce(dbShelter);

      const result = await ShelterService.getShelterById('shelter-uuid-2');

      expect(ShelterRepository.findById).toHaveBeenCalledWith('shelter-uuid-2');
      expect(redis.set).toHaveBeenCalledWith(
        'shelter:detail:shelter-uuid-2',
        JSON.stringify(dbShelter),
        'EX',
        300
      );
      expect(result).toEqual(dbShelter);
    });

    it('should throw 404 AppError when shelter is not found', async () => {
      redis.get.mockResolvedValueOnce(null);
      ShelterRepository.findById.mockResolvedValueOnce(null);

      await expect(ShelterService.getShelterById('missing-uuid')).rejects.toThrow(AppError);
    });
  });

  describe('createShelter', () => {
    it('should upload photo list to Cloudinary if buffers are provided', async () => {
      uploadImageBuffer.mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/shelters/s1.webp',
        public_id: 'cat-cafe/shelters/s1',
      });
      ShelterRepository.create.mockImplementationOnce(async (data) => ({
        id: 'new-shelter-uuid',
        ...data,
      }));

      const fakeBuffer = Buffer.from('fake-image');
      const result = await ShelterService.createShelter(
        {
          name: 'Shelter Baru',
          story: 'Cerita shelter penyelamat kucing jalanan.',
          is_active: true,
        },
        [fakeBuffer]
      );

      expect(uploadImageBuffer).toHaveBeenCalledWith(
        fakeBuffer,
        expect.objectContaining({ folder: 'cat-cafe/shelters' })
      );
      expect(result.photo_url).toBe(
        'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/shelters/s1.webp'
      );
      expect(JSON.parse(result.photo_urls)).toEqual([
        'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/shelters/s1.webp',
      ]);
    });
  });

  describe('deleteShelter', () => {
    it('should delete shelter, remove old Cloudinary photo_urls, and invalidate Redis cache', async () => {
      const existing = {
        id: 'del-uuid',
        name: 'Old Shelter',
        photo_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/shelters/old.webp',
        photo_urls: ['https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/shelters/old.webp'],
      };
      ShelterRepository.findById.mockResolvedValueOnce(existing);
      ShelterRepository.delete.mockResolvedValueOnce(1);

      const res = await ShelterService.deleteShelter('del-uuid');

      expect(ShelterRepository.delete).toHaveBeenCalledWith('del-uuid');
      expect(deleteImageByUrl).toHaveBeenCalledWith(existing.photo_urls[0]);
      expect(redis.del).toHaveBeenCalledWith('shelter:detail:del-uuid');
      expect(res).toBe(true);
    });
  });
});
