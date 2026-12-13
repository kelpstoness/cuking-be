import { Queue, Worker } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { sendOtpEmail, sendReservationEmail } from '../utils/mailer.js';
import { dispatchWaAdminAlert } from '../utils/waWebhook.js';
import { FeedbackRepository } from '../repositories/feedback.repository.js';

export const EMAIL_QUEUE_NAME = 'bilik-kucing-email';
export const WHATSAPP_QUEUE_NAME = 'bilik-kucing-whatsapp';

let emailQueue = null;
let whatsappQueue = null;
let emailWorker = null;
let whatsappWorker = null;

const getBullConnection = () => ({
  host: env.REDIS.HOST,
  port: env.REDIS.PORT,
  ...(env.REDIS.PASSWORD ? { password: env.REDIS.PASSWORD } : {}),
  maxRetriesPerRequest: null,
});

export async function processEmailJob(job) {
  if (job.name === 'otp') {
    return sendOtpEmail(job.data);
  }
  if (job.name === 'reservation') {
    return sendReservationEmail(job.data, { throwOnError: true });
  }
  throw new Error(`Unknown email job type: ${job.name}`);
}

export async function processWhatsappJob(job) {
  const result = await dispatchWaAdminAlert(job.data);
  if (result.skipped) {
    return result;
  }
  if (!result.dispatched) {
    throw new Error(result.error || `WA webhook failed with HTTP ${result.status}`);
  }
  if (job.data?.feedbackId) {
    await FeedbackRepository.update(job.data.feedbackId, { is_wa_notified: true });
  }
  return result;
}

/**
 * Starts persistent BullMQ queues and workers once Redis is connected.
 */
export function initNotificationQueues() {
  if (env.NODE_ENV === 'test' || (emailQueue && whatsappQueue)) {
    return { emailQueue, whatsappQueue };
  }

  const connection = getBullConnection();

  emailQueue = new Queue(EMAIL_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 4,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 200,
      removeOnFail: 500,
    },
  });

  whatsappQueue = new Queue(WHATSAPP_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential', delay: 3000 },
      removeOnComplete: 200,
      removeOnFail: 500,
    },
  });

  emailWorker = new Worker(EMAIL_QUEUE_NAME, processEmailJob, {
    connection,
    concurrency: 3,
  });

  whatsappWorker = new Worker(WHATSAPP_QUEUE_NAME, processWhatsappJob, {
    connection,
    concurrency: 1,
  });

  for (const [name, instance] of [
    ['emailQueue', emailQueue],
    ['whatsappQueue', whatsappQueue],
    ['emailWorker', emailWorker],
    ['whatsappWorker', whatsappWorker],
  ]) {
    instance.on('error', (err) => {
      logger.error(`[QUEUE:${name}] Error: ${err.message}`);
    });
  }

  emailWorker.on('failed', (job, err) => {
    logger.warn(
      `[QUEUE:email] Job ${job?.name || 'unknown'}#${job?.id || '?'} failed (attempt ${job?.attemptsMade || 0}): ${err.message}`
    );
  });

  whatsappWorker.on('failed', (job, err) => {
    logger.warn(
      `[QUEUE:whatsapp] Job ${job?.name || 'unknown'}#${job?.id || '?'} failed (attempt ${job?.attemptsMade || 0}): ${err.message}`
    );
  });

  logger.info('Notification BullMQ queues and workers initialized');
  return { emailQueue, whatsappQueue };
}

export async function closeNotificationQueues() {
  const handles = [emailWorker, whatsappWorker, emailQueue, whatsappQueue].filter(Boolean);
  emailWorker = null;
  whatsappWorker = null;
  emailQueue = null;
  whatsappQueue = null;

  if (handles.length === 0) return;

  await Promise.allSettled(handles.map((handle) => handle.close()));
  logger.info('Notification BullMQ queues closed.');
}

export async function enqueueOtpEmail(payload) {
  if (emailQueue) {
    try {
      await emailQueue.add('otp', payload, { priority: 1 });
      return true;
    } catch (err) {
      logger.warn(`[QUEUE:email] Enqueue OTP failed, sending directly: ${err.message}`);
    }
  }
  return sendOtpEmail(payload);
}

export async function enqueueReservationEmail(payload) {
  if (!payload?.to) return false;

  if (emailQueue) {
    try {
      await emailQueue.add('reservation', payload);
      return true;
    } catch (err) {
      logger.warn(`[QUEUE:email] Enqueue reservation failed, sending directly: ${err.message}`);
    }
  }
  return sendReservationEmail(payload);
}

export async function enqueueWaAdminAlert(payload) {
  if (!env.WA_WEBHOOK?.URL) {
    return { queued: false, dispatched: false, skipped: true };
  }

  const runDirect = async () => {
    const result = await dispatchWaAdminAlert(payload);
    let updatedFeedback = null;
    if (result.dispatched && payload?.feedbackId) {
      updatedFeedback = await FeedbackRepository.update(payload.feedbackId, {
        is_wa_notified: true,
      });
    }
    return { queued: false, ...result, updatedFeedback };
  };

  if (whatsappQueue) {
    try {
      await whatsappQueue.add('admin_alert', payload);
      return { queued: true, dispatched: false, skipped: false };
    } catch (err) {
      logger.warn(`[QUEUE:whatsapp] Enqueue failed, running direct fallback: ${err.message}`);
    }
  }

  return runDirect();
}

export function __setNotificationQueuesForTest({
  emailQueue: mockEmailQueue = null,
  whatsappQueue: mockWhatsappQueue = null,
} = {}) {
  emailQueue = mockEmailQueue;
  whatsappQueue = mockWhatsappQueue;
}
