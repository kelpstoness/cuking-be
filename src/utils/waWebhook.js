import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { SiteSettingRepository } from '../repositories/siteSetting.repository.js';
import { logger } from './logger.js';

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
  const webhookUrl = env.WA_WEBHOOK?.URL;
  if (!webhookUrl) {
    return { status: 'unconfigured', wa_ready: false, wa_state: null };
  }

  const healthUrl = `${webhookUrl.replace(/\/webhook(\/.*)?$/, '').replace(/\/+$/, '')}/health`;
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
