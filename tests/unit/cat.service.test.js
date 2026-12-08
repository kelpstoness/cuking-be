import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CatService, computeAgeCategory } from '../../src/services/cat.service.js';
import { CatRepository } from '../../src/repositories/cat.repository.js';
import { ShelterRepository } from '../../src/repositories/shelter.repository.js';
import { env } from '../../src/config/env.js';
import { redis } from '../../src/config/redis.js';
import { uploadImageBuffer, deleteImageByUrl } from '../../src/config/cloudinary.js';
import { AppError } from '../../src/utils/appError.js';

vi.mock('../../src/repositories/cat.repository.js');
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

describe('CatService Unit Tests', () => {
  let originalWebhookUrl;
  let originalWebhookSecret;
  let originalInboundToken;

  beforeEach(() => {
    vi.clearAllMocks();
    originalWebhookUrl = env.AI_MODEL.CAT_WEBHOOK_URL;
    originalWebhookSecret = env.AI_MODEL.WEBHOOK_SECRET;
    originalInboundToken = env.AI_MODEL.INBOUND_TOKEN;
    env.AI_MODEL.CAT_WEBHOOK_URL = '';
    env.AI_MODEL.WEBHOOK_SECRET = '';
    env.AI_MODEL.INBOUND_TOKEN = '';
  });

  afterEach(() => {
    env.AI_MODEL.CAT_WEBHOOK_URL = originalWebhookUrl;
    env.AI_MODEL.WEBHOOK_SECRET = originalWebhookSecret;
    env.AI_MODEL.INBOUND_TOKEN = originalInboundToken;
    vi.restoreAllMocks();
  });

  describe('computeAgeCategory', () => {
    it('should return Kitten when age < 1, Remaja when 1 <= age < 3, and Dewasa when age >= 3', () => {
      expect(computeAgeCategory(2026, 2026)).toBe('Kitten');
      expect(computeAgeCategory(2025, 2026)).toBe('Remaja');
      expect(computeAgeCategory(2024, 2026)).toBe('Remaja');
      expect(computeAgeCategory(2023, 2026)).toBe('Dewasa');
    });
  });

  describe('dispatchCatModelEvent (Prototype)', () => {
    it('should skip HTTP dispatch cleanly when AI_CAT_WEBHOOK_URL is unset', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      const result = await CatService.dispatchCatModelEvent({
        event: 'cat.created',
        cat: { id: 'cat-1', cat_code: 'BK001', status: 'Tersedia' },
      });

      expect(result.skipped).toBe(true);
      expect(result.prototype).toBe(true);
      expect(result.payload.event).toBe('cat.created');
      expect(result.payload.cat_code).toBe('BK001');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('should send secret & bearer headers when configured and stay non-fatal on fetch error', async () => {
      env.AI_MODEL.CAT_WEBHOOK_URL = 'https://ai.bilikkucing.test/events/cats';
      env.AI_MODEL.WEBHOOK_SECRET = 'ai-secret-123';
      env.AI_MODEL.INBOUND_TOKEN = 'ai-bearer-token';

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        status: 200,
      });

      const okRes = await CatService.dispatchCatModelEvent({
        event: 'cat.updated',
        cat: { id: 'cat-1', cat_code: 'BK001', status: 'Tersedia' },
      });

      expect(okRes.dispatched).toBe(true);
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://ai.bilikkucing.test/events/cats',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'x-ai-webhook-secret': 'ai-secret-123',
            Authorization: 'Bearer ai-bearer-token',
          }),
        })
      );

      fetchSpy.mockRejectedValueOnce(new Error('ECONNREFUSED'));
      const failRes = await CatService.dispatchCatModelEvent({
        event: 'cat.updated',
        cat: { id: 'cat-1', cat_code: 'BK001', status: 'Tersedia' },
      });

      expect(failRes.dispatched).toBe(false);
      expect(failRes.error).toBe('ECONNREFUSED');
    });
  });

  describe('createCat', () => {
    const basePayload = {
      name: 'Spot',
      birth_year: new Date().getFullYear() - 1,
      gender: 'Jantan',
      weight_kg: 3.2,
      story: 'Kucing periang yang suka bermain di Bilik Kucing Cat Cafe.',
      care_needs: 'Vaksin rutin; Waktu bermain rutin',
    };

    it('should auto-generate cat_code and age_category, upload photos, and emit prototype event', async () => {
      CatRepository.getNextCatCode.mockResolvedValueOnce('BK007');
      uploadImageBuffer.mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cats/spot.webp',
      });
      CatRepository.create.mockImplementationOnce(async (payload, photoUrls) => ({
        id: 'cat-uuid-7',
        ...payload,
        photos: photoUrls.map((url, idx) => ({ photo_url: url, is_primary: idx === 0 })),
      }));

      const result = await CatService.createCat(basePayload, [Buffer.from('img-bytes')]);

      expect(CatRepository.getNextCatCode).toHaveBeenCalled();
      expect(result.cat_code).toBe('BK007');
      expect(result.age_category).toBe('Remaja');
      expect(result.photo_url).toBe(
        'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cats/spot.webp'
      );
      expect(result.sync_event.event).toBe('cat.created');
    });

    it('should throw 422 when no photo buffer or URL is provided', async () => {
      await expect(CatService.createCat(basePayload, [])).rejects.toMatchObject({
        statusCode: 422,
      });
    });

    it('should throw 409 when provided cat_code already exists', async () => {
      CatRepository.findByCatCode.mockResolvedValueOnce({ id: 'existing-1', cat_code: 'BK001' });

      await expect(
        CatService.createCat(
          {
            ...basePayload,
            cat_code: 'BK001',
            photo_url: 'https://images.unsplash.com/photo-1573865526739-10659fec78a5',
          },
          []
        )
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it('should throw 404 if shelter_id does not exist', async () => {
      ShelterRepository.findById.mockResolvedValueOnce(null);

      await expect(
        CatService.createCat(
          {
            ...basePayload,
            shelter_id: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
            photo_url: 'https://images.unsplash.com/photo-1573865526739-10659fec78a5',
          },
          []
        )
      ).rejects.toBeInstanceOf(AppError);
    });
  });

  describe('updateCatStatus', () => {
    const validUuid = '8ce599f6-50a4-4d60-83fc-7aab98cd20c3';
    it('should default is_in_cafe to Tidak when status is set to Diadopsi and reject invalid deceased_date', async () => {
      CatRepository.findById.mockResolvedValueOnce({
        id: validUuid,
        cat_code: 'BK001',
        birth_year: 2023,
        status: 'Tersedia',
      });
      CatRepository.update.mockResolvedValueOnce({
        id: validUuid,
        cat_code: 'BK001',
        status: 'Diadopsi',
        is_in_cafe: 'Tidak',
      });

      const res = await CatService.updateCatStatus(validUuid, { status: 'Diadopsi' });

      expect(CatRepository.update).toHaveBeenCalledWith(
        validUuid,
        { status: 'Diadopsi', is_in_cafe: 'Tidak' },
        null
      );
      expect(redis.del).toHaveBeenCalledWith(`cat:detail:${validUuid}`, 'cat:detail:BK001');
      expect(res.sync_event.event).toBe('cat.status_changed');

      CatRepository.findById.mockResolvedValueOnce({
        id: validUuid,
        cat_code: 'BK001',
        birth_year: 2023,
      });
      await expect(
        CatService.updateCatStatus(validUuid, {
          status: 'Tidak Tersedia',
          deceased_date: '2020-01-01',
        })
      ).rejects.toMatchObject({ statusCode: 422 });
    });
  });

  describe('deleteCat', () => {
    const validUuid = '8ce599f6-50a4-4d60-83fc-7aab98cd20c3';
    it('should delete cat, clean up Cloudinary photos, and invalidate Redis cache', async () => {
      CatRepository.findById.mockResolvedValueOnce({
        id: validUuid,
        cat_code: 'BK001',
        photo_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cats/a.webp',
        photos: [
          { photo_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cats/a.webp' },
          { photo_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/cats/b.webp' },
        ],
      });
      CatRepository.delete.mockResolvedValueOnce(1);

      const res = await CatService.deleteCat(validUuid);

      expect(res).toBe(true);
      expect(deleteImageByUrl).toHaveBeenCalledTimes(2);
      expect(redis.del).toHaveBeenCalledWith(`cat:detail:${validUuid}`, 'cat:detail:BK001');
    });
  });
});
