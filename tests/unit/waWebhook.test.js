import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/repositories/siteSetting.repository.js', () => ({
  SiteSettingRepository: {
    getFirst: vi.fn(),
  },
}));

vi.mock('../../src/repositories/feedback.repository.js', () => ({
  FeedbackRepository: {
    create: vi.fn(),
    update: vi.fn(),
  },
}));

import { env } from '../../src/config/env.js';
import { SiteSettingRepository } from '../../src/repositories/siteSetting.repository.js';
import { FeedbackRepository } from '../../src/repositories/feedback.repository.js';
import { dispatchWaAdminAlert } from '../../src/utils/waWebhook.js';
import { FeedbackService } from '../../src/services/feedback.service.js';
import { AdoptionService } from '../../src/services/adoption.service.js';
import { updateSiteSettingsSchema } from '../../src/validations/siteSetting.validation.js';

describe('waWebhook dispatcher & negative feedback alert', () => {
  const originalUrl = env.WA_WEBHOOK.URL;
  const originalSecret = env.WA_WEBHOOK.SECRET;
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    env.WA_WEBHOOK.URL = '';
    env.WA_WEBHOOK.SECRET = '';
  });

  afterEach(() => {
    env.WA_WEBHOOK.URL = originalUrl;
    env.WA_WEBHOOK.SECRET = originalSecret;
    global.fetch = originalFetch;
  });

  it('skips dispatch immediately when WA_WEBHOOK_URL is not configured', async () => {
    global.fetch = vi.fn();

    const result = await dispatchWaAdminAlert({
      event: 'reservation.created',
      data: { reservation_code: 'RSV-2026-11112222' },
    });

    expect(result).toEqual({ dispatched: false, skipped: true });
    expect(SiteSettingRepository.getFirst).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('posts signed event payload to WA_WEBHOOK_URL and prefers adoption_whatsapp_number for adoption events', async () => {
    env.WA_WEBHOOK.URL = 'https://wa.example.com/webhook/events';
    env.WA_WEBHOOK.SECRET = 'super-secret-token';
    SiteSettingRepository.getFirst.mockResolvedValue({
      whatsapp_number: '6281299998888',
      adoption_whatsapp_number: '6281377776666',
    });
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });

    const result = await dispatchWaAdminAlert({
      event: 'adoption.ticket_created',
      data: { ticket_code: 'ADP-2026-AABBCCDD' },
    });

    expect(result).toEqual({ dispatched: true, skipped: false, status: 200 });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://wa.example.com/webhook/events');
    expect(options.headers['x-wa-webhook-secret']).toBe('super-secret-token');
    const body = JSON.parse(options.body);
    expect(body.event).toBe('adoption.ticket_created');
    expect(body.to).toBe('6281377776666');
    expect(body.data.ticket_code).toBe('ADP-2026-AABBCCDD');
  });

  it('marks is_wa_notified = true on negative feedback when webhook dispatch succeeds', async () => {
    env.WA_WEBHOOK.URL = 'https://wa.example.com/webhook/events';
    SiteSettingRepository.getFirst.mockResolvedValue({ whatsapp_number: '6281299998888' });
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });

    FeedbackRepository.create.mockResolvedValue({
      id: 'fb-1',
      customer_name: 'Dina',
      rating: 1,
      comment: 'Pelayanan lama',
      sentiment_label: 'Negatif',
      sentiment_confidence: null,
      is_wa_notified: false,
      created_at: '2026-12-13T10:00:00.000Z',
    });
    FeedbackRepository.update.mockResolvedValue({
      id: 'fb-1',
      customer_name: 'Dina',
      rating: 1,
      comment: 'Pelayanan lama',
      sentiment_label: 'Negatif',
      sentiment_confidence: null,
      is_wa_notified: true,
      created_at: '2026-12-13T10:00:00.000Z',
    });

    const result = await FeedbackService.createFeedback({
      customer_name: 'Dina',
      rating: 1,
      comment: 'Pelayanan lama',
    });

    expect(FeedbackRepository.update).toHaveBeenCalledWith('fb-1', { is_wa_notified: true });
    expect(result.is_wa_notified).toBe(true);
  });

  it('never throws when WA_WEBHOOK_URL fails or rejects', async () => {
    env.WA_WEBHOOK.URL = 'https://wa.example.com/webhook/events';
    SiteSettingRepository.getFirst.mockResolvedValue({ whatsapp_number: '6281299998888' });
    global.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));

    const result = await dispatchWaAdminAlert({
      event: 'feedback.negative',
      data: { comment: 'Kucingnya ngumpet terus' },
    });

    expect(result.dispatched).toBe(false);
    expect(result.error).toBe('ECONNREFUSED');
  });
});

describe('adoption_whatsapp_number routing & validation', () => {
  it('uses adoption_whatsapp_number for adoption WA URL and falls back to whatsapp_number when empty', async () => {
    const ticket = {
      ticket_code: 'ADP-2026-12345678',
      applicant_name: 'Sari',
      whatsapp_number: '081200001111',
      city_or_address: 'Depok',
      risk_level: 'Aman',
      proposed_interview_date: '2026-12-20',
      proposed_interview_time: '14:00',
    };
    const cat = { name: 'Mochi', cat_code: 'BK001' };

    const withDedicated = await AdoptionService.buildWhatsappConfirmationUrl(ticket, cat, {
      whatsapp_number: '6281111111111',
      adoption_whatsapp_number: '089988887777',
    });
    expect(withDedicated).toContain('https://wa.me/6289988887777?');

    const withFallback = await AdoptionService.buildWhatsappConfirmationUrl(ticket, cat, {
      whatsapp_number: '081122334455',
      adoption_whatsapp_number: null,
    });
    expect(withFallback).toContain('https://wa.me/6281122334455?');
  });

  it('validates adoption_whatsapp_number in updateSiteSettingsSchema', () => {
    expect(updateSiteSettingsSchema.safeParse({ adoption_whatsapp_number: '6281234567890' }).success).toBe(true);
    expect(updateSiteSettingsSchema.safeParse({ adoption_whatsapp_number: null }).success).toBe(true);
    expect(updateSiteSettingsSchema.safeParse({ adoption_whatsapp_number: '' }).success).toBe(true);
    expect(updateSiteSettingsSchema.safeParse({ adoption_whatsapp_number: '123' }).success).toBe(false);
  });
});
