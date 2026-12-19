import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { SiteSettingRepository } from '../repositories/siteSetting.repository.js';
import { AppError } from './appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from './logger.js';

function getWaServiceBaseUrl({ throwIfUnconfigured = false } = {}) {
  const webhookUrl = env.WA_WEBHOOK?.URL;
  if (!webhookUrl) {
    if (throwIfUnconfigured) {
      throw new AppError(
        'WA_WEBHOOK_URL is not configured on the server.',
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }
    return null;
  }

  return webhookUrl.replace(/\/webhook(\/.*)?$/, '').replace(/\/+$/, '');
}

async function callWaService({ path, method = 'GET', body = null, timeoutMs = 8000 }) {
  const baseUrl = getWaServiceBaseUrl({ throwIfUnconfigured: true });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers = {};
    if (env.WA_WEBHOOK?.SECRET) {
      headers['x-wa-webhook-secret'] = env.WA_WEBHOOK.SECRET;
    }
    if (body !== null) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const json = await response.json().catch(() => null);
    if (!response.ok) {
      const upstreamMessage = json?.message || `WhatsApp service returned HTTP ${response.status}`;
      if ([400, 422, 503].includes(response.status)) {
        throw new AppError(upstreamMessage, response.status);
      }
      throw new AppError(upstreamMessage, HttpStatus.BAD_GATEWAY);
    }

    return json?.data ?? null;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    logger.warn(`[WA SERVICE] Request ${method} ${path} failed: ${error.message}`);
    throw new AppError(
      'Failed to communicate with WhatsApp service.',
      HttpStatus.BAD_GATEWAY
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchWaSessionStatus({ timeoutMs = 8000 } = {}) {
  return callWaService({ path: '/status', method: 'GET', timeoutMs });
}

export async function resetWaSession({ timeoutMs = 15000 } = {}) {
  return callWaService({ path: '/session/reset', method: 'POST', timeoutMs });
}

export async function sendWaTestMessage({ to = null, message = '' } = {}, { timeoutMs = 10000 } = {}) {
  const trimmedTo = typeof to === 'string' ? to.trim() : '';
  let targetNumber = trimmedTo || null;
  if (!targetNumber) {
    const settings = await SiteSettingRepository.getFirst();
    targetNumber = settings?.whatsapp_number || null;
  }

  if (!targetNumber) {
    throw new AppError('Target WhatsApp number is not configured.', HttpStatus.BAD_REQUEST);
  }

  const finalMessage =
    (typeof message === 'string' && message.trim()) ||
    'Tes koneksi WhatsApp dari Dashboard Admin Bilik Kucing.';

  return callWaService({
    path: '/webhook/send',
    method: 'POST',
    body: { to: targetNumber, message: finalMessage },
    timeoutMs,
  });
}

/**
 * Dispatches an outbound admin notification to the standalone WhatsApp webhook service.
 * Never throws so core business flows succeed even when the WA service is offline.
 */
export async function dispatchWaAdminAlert({ event, to = null, data = {} }) {
  const webhookUrl = env.WA_WEBHOOK?.URL;
  if (!webhookUrl) {
    return { dispatched: false, skipped: true };
  }

  const controller = new AbortController();
  const timeoutMs = env.WA_WEBHOOK?.TIMEOUT_MS || 8000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let targetNumber = to;
    if (!targetNumber) {
      const settings = await SiteSettingRepository.getFirst();
      targetNumber = event?.startsWith('adoption.')
        ? settings?.adoption_whatsapp_number || settings?.whatsapp_number || null
        : settings?.whatsapp_number || null;
    }

    const headers = { 'Content-Type': 'application/json' };
    if (env.WA_WEBHOOK?.SECRET) {
      headers['x-wa-webhook-secret'] = env.WA_WEBHOOK.SECRET;
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        event_id: crypto.randomUUID(),
        event,
        to: targetNumber,
        data,
        sent_at: new Date().toISOString(),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      logger.warn(`[WA WEBHOOK] Gagal kirim event ${event}: HTTP ${response.status}`);
      return { dispatched: false, skipped: false, status: response.status };
    }

    return { dispatched: true, skipped: false, status: response.status };
  } catch (error) {
    logger.warn(`[WA WEBHOOK] Error kirim event ${event}: ${error.message}`);
    return { dispatched: false, skipped: false, error: error.message };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks connectivity and WhatsApp readiness of the external WA webhook service.
 */
export async function checkWaWebhookHealth({ timeoutMs = 2500 } = {}) {
  const baseUrl = getWaServiceBaseUrl();
  if (!baseUrl) {
    return { status: 'unconfigured', wa_ready: false, wa_state: null };
  }

  const healthUrl = `${baseUrl}/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(healthUrl, {
      method: 'GET',
      signal: controller.signal,
    });

    if (!response.ok) {
      return { status: 'disconnected', wa_ready: false, wa_state: null };
    }

    const body = await response.json().catch(() => null);
    const waReady = Boolean(body?.wa_ready);
    return {
      status: waReady ? 'connected' : 'degraded',
      wa_ready: waReady,
      wa_state: body?.wa_state || 'unknown',
    };
  } catch {
    return { status: 'disconnected', wa_ready: false, wa_state: null };
  } finally {
    clearTimeout(timer);
  }
}
