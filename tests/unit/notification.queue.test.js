import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/utils/mailer.js', () => ({
  sendOtpEmail: vi.fn().mockResolvedValue(true),
  sendReservationEmail: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../src/utils/waWebhook.js', () => ({
  dispatchWaAdminAlert: vi.fn(),
}));

vi.mock('../../src/repositories/feedback.repository.js', () => ({
  FeedbackRepository: {
    update: vi.fn().mockResolvedValue({ id: 'fb-1', is_wa_notified: true }),
  },
}));

import { env } from '../../src/config/env.js';
import { sendOtpEmail, sendReservationEmail } from '../../src/utils/mailer.js';
import { dispatchWaAdminAlert } from '../../src/utils/waWebhook.js';
import { FeedbackRepository } from '../../src/repositories/feedback.repository.js';
import {
  __setNotificationQueuesForTest,
  enqueueOtpEmail,
  enqueueReservationEmail,
  enqueueWaAdminAlert,
  processEmailJob,
  processWhatsappJob,
} from '../../src/queues/notification.queue.js';

describe('Notification BullMQ queue & fallback', () => {
  const originalWaUrl = env.WA_WEBHOOK.URL;

  beforeEach(() => {
    vi.clearAllMocks();
    __setNotificationQueuesForTest({ emailQueue: null, whatsappQueue: null });
    env.WA_WEBHOOK.URL = '';
  });

  afterEach(() => {
    __setNotificationQueuesForTest({ emailQueue: null, whatsappQueue: null });
    env.WA_WEBHOOK.URL = originalWaUrl;
  });

  it('enqueues OTP & reservation emails when emailQueue is active and falls back directly when Redis enqueue fails', async () => {
    const emailQueue = { add: vi.fn().mockResolvedValue({ id: 'job-1' }) };
    __setNotificationQueuesForTest({ emailQueue });

    await enqueueOtpEmail({ to: 'user@example.com', otp: '123456', purpose: 'verify_email' });
    expect(emailQueue.add).toHaveBeenCalledWith(
      'otp',
      { to: 'user@example.com', otp: '123456', purpose: 'verify_email' },
      { priority: 1 }
    );
    expect(sendOtpEmail).not.toHaveBeenCalled();

    emailQueue.add.mockRejectedValueOnce(new Error('Redis ECONNREFUSED'));
    await enqueueReservationEmail({ to: 'guest@example.com', event: 'created' });
    expect(sendReservationEmail).toHaveBeenCalledWith({
      to: 'guest@example.com',
      event: 'created',
    });
  });

  it('skips enqueueReservationEmail when recipient email is missing', async () => {
    const emailQueue = { add: vi.fn() };
    __setNotificationQueuesForTest({ emailQueue });

    const ok = await enqueueReservationEmail({ to: '', event: 'created' });
    expect(ok).toBe(false);
    expect(emailQueue.add).not.toHaveBeenCalled();
  });

  it('enqueues WA admin alert when whatsappQueue is active and runs direct fallback when queue is null', async () => {
    env.WA_WEBHOOK.URL = 'https://wa.example.com/webhook/events';
    const whatsappQueue = { add: vi.fn().mockResolvedValue({ id: 'wa-1' }) };
    __setNotificationQueuesForTest({ whatsappQueue });

    const queuedRes = await enqueueWaAdminAlert({
      event: 'reservation.created',
      data: { reservation_code: 'RSV-2026-11112222' },
    });
    expect(queuedRes).toEqual({ queued: true, dispatched: false, skipped: false });
    expect(whatsappQueue.add).toHaveBeenCalledWith('admin_alert', {
      event: 'reservation.created',
      data: { reservation_code: 'RSV-2026-11112222' },
    });

    __setNotificationQueuesForTest({ whatsappQueue: null });
    dispatchWaAdminAlert.mockResolvedValueOnce({ dispatched: true, skipped: false, status: 200 });
    const directRes = await enqueueWaAdminAlert({
      event: 'feedback.negative',
      feedbackId: 'fb-1',
      data: { comment: 'Antre lama' },
    });
    expect(FeedbackRepository.update).toHaveBeenCalledWith('fb-1', { is_wa_notified: true });
    expect(directRes.dispatched).toBe(true);
    expect(directRes.queued).toBe(false);
  });

  it('processEmailJob routes otp and reservation (with throwOnError: true)', async () => {
    await processEmailJob({ name: 'otp', data: { to: 'a@b.com', otp: '654321' } });
    expect(sendOtpEmail).toHaveBeenCalledWith({ to: 'a@b.com', otp: '654321' });

    await processEmailJob({ name: 'reservation', data: { to: 'a@b.com', event: 'confirmed' } });
    expect(sendReservationEmail).toHaveBeenCalledWith(
      { to: 'a@b.com', event: 'confirmed' },
      { throwOnError: true }
    );
  });

  it('processWhatsappJob throws on failure for BullMQ retry and marks feedback notified on success', async () => {
    dispatchWaAdminAlert.mockResolvedValueOnce({
      dispatched: false,
      skipped: false,
      status: 503,
    });
    await expect(
      processWhatsappJob({
        name: 'admin_alert',
        data: { event: 'adoption.ticket_created', data: {} },
      })
    ).rejects.toThrow('WA webhook failed with HTTP 503');

    dispatchWaAdminAlert.mockResolvedValueOnce({
      dispatched: true,
      skipped: false,
      status: 200,
    });
    await processWhatsappJob({
      name: 'admin_alert',
      data: { event: 'feedback.negative', feedbackId: 'fb-1', data: {} },
    });
    expect(FeedbackRepository.update).toHaveBeenCalledWith('fb-1', { is_wa_notified: true });
  });
});
