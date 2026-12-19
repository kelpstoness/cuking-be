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

vi.mock('../../src/repositories/shelter.repository.js');
vi.mock('../../src/repositories/user.repository.js');
vi.mock('../../src/config/cloudinary.js', () => ({
  uploadImageBuffer: vi.fn().mockResolvedValue({
    url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/shelters/photo.webp',
    public_id: 'cat-cafe/shelters/photo',
  }),
  deleteImageByUrl: vi.fn().mockResolvedValue(true),
}));

import { ShelterRepository } from '../../src/repositories/shelter.repository.js';
import { UserRepository } from '../../src/repositories/user.repository.js';
import { AuthService } from '../../src/services/auth.service.js';
import app from '../../src/app.js';

describe('Shelter Endpoints Integration Tests', () => {
  const sampleShelterId = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';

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

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /api/v1/shelters (Public)', () => {
    it('should return paginated shelters with 200', async () => {
      ShelterRepository.findAll.mockResolvedValueOnce({
        shelters: [
          {
            id: sampleShelterId,
            name: 'Rumah Singgah Kucing Bandung',
            story: 'Cerita lengkap rumah singgah kucing di Bandung.',
            is_active: true,
          },
        ],
        total: 1,
      });

      const res = await request(app).get('/api/v1/shelters?page=1&limit=10&is_active=true');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.meta.total).toBe(1);
    });
  });

  describe('GET /api/v1/shelters/:id (Public)', () => {
    it('should return 422 when id is not a valid UUID', async () => {
      const res = await request(app).get('/api/v1/shelters/not-a-uuid');

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
    });

    it('should return 200 with shelter detail for valid UUID', async () => {
      ShelterRepository.findById.mockResolvedValueOnce({
        id: sampleShelterId,
        name: 'PawFriends Rescue',
        story: 'Komunitas penyelamat kucing Jakarta Selatan.',
        is_active: true,
      });

      const res = await request(app).get(`/api/v1/shelters/${sampleShelterId}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('PawFriends Rescue');
    });
  });

  describe('POST /api/v1/shelters (Admin Only)', () => {
    it('should return 403 when a normal user tries to create a shelter', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'user-uuid-1',
        full_name: 'Normal User',
        email: 'user@catcafe.com',
        role: 'user',
      });

      const res = await request(app)
        .post('/api/v1/shelters')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          name: 'Shelter Baru',
          story: 'Cerita shelter baru yang panjang minimal 10 karakter.',
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('should create shelter and return 201 when requested by admin', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        full_name: 'Admin Bilik Kucing',
        email: 'admin@catcafe.com',
        role: 'admin',
      });

      ShelterRepository.create.mockResolvedValueOnce({
        id: sampleShelterId,
        name: 'Shelter Harapan Kucing',
        story: 'Tempat penampungan dan perawatan kucing terlantar.',
        contact_info: '08123456789',
        photo_url: null,
        is_active: true,
      });

      const res = await request(app)
        .post('/api/v1/shelters')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Shelter Harapan Kucing',
          story: 'Tempat penampungan dan perawatan kucing terlantar.',
          contact_info: '08123456789',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Shelter Harapan Kucing');
    });

    it('should create shelter with address, google_maps_url, and donation_accounts serialized as JSON', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        full_name: 'Admin Bilik Kucing',
        email: 'admin@catcafe.com',
        role: 'admin',
      });

      const accounts = [
        { bank_name: 'BCA', account_number: '1234567890', account_name: 'Yayasan Harapan Kucing' },
        { bank_name: 'GoPay', account_number: '081234567890', account_name: 'Harapan Kucing' },
      ];

      ShelterRepository.create.mockImplementationOnce(async (payload) => ({
        id: sampleShelterId,
        ...payload,
        photo_urls: JSON.parse(payload.photo_urls),
        donation_accounts: JSON.parse(payload.donation_accounts),
      }));

      const res = await request(app)
        .post('/api/v1/shelters')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Shelter Harapan Kucing',
          story: 'Tempat penampungan dan perawatan kucing terlantar.',
          address: 'Jl. Margonda Raya No. 10, Depok',
          google_maps_url: 'https://maps.google.com/?q=-6.3728,106.8317',
          donation_accounts: accounts,
        });

      expect(res.status).toBe(201);
      expect(ShelterRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          address: 'Jl. Margonda Raya No. 10, Depok',
          google_maps_url: 'https://maps.google.com/?q=-6.3728,106.8317',
          donation_accounts: JSON.stringify(accounts),
        })
      );
      expect(res.body.data.donation_accounts).toEqual(accounts);
    });

    it('should return 422 for invalid google_maps_url or donation_accounts entries', async () => {
      const mockAdmin = () =>
        UserRepository.findById.mockResolvedValueOnce({
          id: 'admin-uuid-1',
          full_name: 'Admin Bilik Kucing',
          email: 'admin@catcafe.com',
          role: 'admin',
        });

      mockAdmin();
      const badUrlRes = await request(app)
        .post('/api/v1/shelters')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Shelter Invalid URL',
          story: 'Cerita shelter minimal 10 karakter.',
          google_maps_url: 'not-a-valid-url',
        });
      expect(badUrlRes.status).toBe(422);

      mockAdmin();
      const missingAccRes = await request(app)
        .post('/api/v1/shelters')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Shelter Invalid Account',
          story: 'Cerita shelter minimal 10 karakter.',
          donation_accounts: [{ bank_name: 'BCA', account_name: 'Yayasan' }],
        });
      expect(missingAccRes.status).toBe(422);

      mockAdmin();
      const shortBankRes = await request(app)
        .post('/api/v1/shelters')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Shelter Short Bank',
          story: 'Cerita shelter minimal 10 karakter.',
          donation_accounts: [
            { bank_name: 'A', account_number: '123456', account_name: 'Yayasan' },
          ],
        });
      expect(shortBankRes.status).toBe(422);

      mockAdmin();
      const badJsonRes = await request(app)
        .post('/api/v1/shelters')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Shelter Bad JSON',
          story: 'Cerita shelter minimal 10 karakter.',
          donation_accounts: '[{bank_name:broken',
        });
      expect(badJsonRes.status).toBe(422);
    });
  });

  describe('PUT /api/v1/shelters/:id (Admin Only)', () => {
    it('should update location and donation_accounts from JSON string and allow clearing fields', async () => {
      const mockAdmin = () =>
        UserRepository.findById.mockResolvedValueOnce({
          id: 'admin-uuid-1',
          full_name: 'Admin Bilik Kucing',
          email: 'admin@catcafe.com',
          role: 'admin',
        });

      const accounts = [
        { bank_name: 'Mandiri', account_number: '9876543210', account_name: 'Rumah Singgah' },
      ];

      mockAdmin();
      ShelterRepository.findById.mockResolvedValueOnce({
        id: sampleShelterId,
        name: 'Shelter Harapan Kucing',
        address: null,
        google_maps_url: null,
        donation_accounts: [],
      });
      ShelterRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleShelterId,
        ...payload,
        donation_accounts: JSON.parse(payload.donation_accounts),
      }));

      const updateRes = await request(app)
        .put(`/api/v1/shelters/${sampleShelterId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          address: 'Jl. Kemang Selatan No. 12',
          google_maps_url: 'https://maps.google.com/?q=Kemang',
          donation_accounts: JSON.stringify(accounts),
        });

      expect(updateRes.status).toBe(200);
      expect(ShelterRepository.update).toHaveBeenCalledWith(
        sampleShelterId,
        expect.objectContaining({
          address: 'Jl. Kemang Selatan No. 12',
          google_maps_url: 'https://maps.google.com/?q=Kemang',
          donation_accounts: JSON.stringify(accounts),
        })
      );
      expect(updateRes.body.data.donation_accounts).toEqual(accounts);

      mockAdmin();
      ShelterRepository.findById.mockResolvedValueOnce({
        id: sampleShelterId,
        name: 'Shelter Harapan Kucing',
        address: 'Jl. Kemang Selatan No. 12',
        google_maps_url: 'https://maps.google.com/?q=Kemang',
        donation_accounts: accounts,
      });
      ShelterRepository.update.mockImplementationOnce(async (_id, payload) => ({
        id: sampleShelterId,
        ...payload,
        donation_accounts: JSON.parse(payload.donation_accounts),
      }));

      const clearRes = await request(app)
        .put(`/api/v1/shelters/${sampleShelterId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          address: '',
          google_maps_url: '',
          donation_accounts: null,
        });

      expect(clearRes.status).toBe(200);
      expect(ShelterRepository.update).toHaveBeenLastCalledWith(
        sampleShelterId,
        expect.objectContaining({
          address: null,
          google_maps_url: null,
          donation_accounts: '[]',
        })
      );
    });
  });

  describe('PUT /api/v1/shelters/:id/photo (Admin Only)', () => {
    it('should upload shelter photo and return 200', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        full_name: 'Admin Bilik Kucing',
        email: 'admin@catcafe.com',
        role: 'admin',
      });
      ShelterRepository.findById.mockResolvedValueOnce({
        id: sampleShelterId,
        name: 'Shelter Harapan Kucing',
        photo_url: null,
      });
      ShelterRepository.update.mockResolvedValueOnce({
        id: sampleShelterId,
        name: 'Shelter Harapan Kucing',
        photo_url: 'https://res.cloudinary.com/demo/image/upload/v1/cat-cafe/shelters/photo.webp',
      });

      const res = await request(app)
        .put(`/api/v1/shelters/${sampleShelterId}/photo`)
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('photo', Buffer.from('fake-png'), {
          filename: 'shelter.png',
          contentType: 'image/png',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.photo_url).toContain('res.cloudinary.com');
    });
  });

  describe('DELETE /api/v1/shelters/:id (Admin Only)', () => {
    it('should delete shelter and return 200', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        full_name: 'Admin Bilik Kucing',
        email: 'admin@catcafe.com',
        role: 'admin',
      });
      ShelterRepository.findById.mockResolvedValueOnce({
        id: sampleShelterId,
        name: 'Shelter Harapan Kucing',
        photo_url: null,
      });
      ShelterRepository.delete.mockResolvedValueOnce(1);

      const res = await request(app)
        .delete(`/api/v1/shelters/${sampleShelterId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('POST /api/v1/shelters/import (Admin Only)', () => {
    it('should import shelters from CSV file and return 201', async () => {
      UserRepository.findById.mockResolvedValueOnce({
        id: 'admin-uuid-1',
        full_name: 'Admin Bilik Kucing',
        email: 'admin@catcafe.com',
        role: 'admin',
      });
      ShelterRepository.bulkCreate.mockImplementationOnce(async (rows) =>
        rows.map((r, i) => ({ id: `shelter-id-${i}`, ...r, photo_urls: JSON.parse(r.photo_urls) }))
      );

      const csvContent = [
        'name,story,contact_info,is_active,photo_urls',
        'Rumah Empon,Shelter penyelamat kucing di Jakarta Selatan sejak 2018.,08123456789,true,https://images.unsplash.com/photo-1',
      ].join('\n');

      const res = await request(app)
        .post('/api/v1/shelters/import')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('file', Buffer.from(csvContent, 'utf-8'), {
          filename: 'shelters.csv',
          contentType: 'text/csv',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.imported_count).toBe(1);
    });
  });
});
