import fs from 'fs';
import path from 'path';
import winston from 'winston';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { logger, getRequestId } from './logger.js';

export const SECURITY_EVENTS = [
  'RATE_LIMIT_EXCEEDED',
  'AUTH_FAILED',
  'ACCESS_FORBIDDEN',
  'REFRESH_TOKEN_REUSE',
  'SUSPICIOUS_PROBE',
  'SECURITY_ALERT',
];

const SECURITY_ALERT_THRESHOLD = 10;
const STRIKE_WINDOW_SECONDS = 900; // 15 minutes
const MAX_BUFFER_ENTRIES = 200;
const SECURITY_LOG_PATH = path.resolve(process.cwd(), 'logs', 'security.log');

const recentLogsBuffer = [];
const memoryStrikeMap = new Map();

let fileSecurityLogger = null;
const getFileSecurityLogger = () => {
  if (env.NODE_ENV === 'test') return null;
  if (fileSecurityLogger) return fileSecurityLogger;

  const logDir = path.dirname(SECURITY_LOG_PATH);
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }

  fileSecurityLogger = winston.createLogger({
    level: 'info',
    format: winston.format.json(),
    transports: [
      new winston.transports.File({
        filename: SECURITY_LOG_PATH,
        maxsize: 5 * 1024 * 1024,
        maxFiles: 5,
      }),
    ],
  });

  return fileSecurityLogger;
};

export const getClientIp = (req) => {
  const raw = req?.ip || req?.socket?.remoteAddress || 'unknown';
  return String(raw).replace(/^::ffff:/, '');
};

export const sanitizeUrl = (rawUrl) => {
  const url = String(rawUrl || '/');
  return url.replace(
    /([?&](?:token|password|otp|secret|key|api_key)=)[^&]*/gi,
    '$1[REDACTED]'
  );
};

const PROBE_PATH_PATTERNS = [
  { regex: /\/\.env(?:\.|$|\/)/i, reason: 'Probe for sensitive .env file' },
  { regex: /\/\.git(?:\/|$)/i, reason: 'Probe for exposed .git repository' },
  { regex: /\/(?:wp-admin|wp-login|phpmyadmin|xmlrpc\.php|adminer)/i, reason: 'CMS/Admin scanner probe' },
  { regex: /\/etc\/passwd/i, reason: 'System file traversal probe' },
  { regex: /\.\.[/\\]/, reason: 'Directory traversal sequence detected' },
];

const INJECTION_PATTERNS = [
  { regex: /\bunion\s+(?:all\s+)?select\b/i, reason: 'Suspected SQL injection probe (UNION SELECT)' },
  { regex: /(?:'|%27)\s*(?:or|and)\s+1\s*=\s*1/i, reason: 'Suspected SQL injection probe (OR 1=1)' },
  { regex: /<script\b/i, reason: 'Suspected XSS probe (<script>)' },
  { regex: /javascript\s*:/i, reason: 'Suspected XSS probe (javascript: URI)' },
];

export const detectSuspiciousRequest = (req) => {
  const rawUrl = String(req?.originalUrl || req?.url || '');
  let decodedUrl = rawUrl;
  try {
    decodedUrl = decodeURIComponent(rawUrl);
  } catch {
    // Keep rawUrl if malformed URI encoding
  }

  for (const p of PROBE_PATH_PATTERNS) {
    if (p.regex.test(rawUrl) || p.regex.test(decodedUrl)) {
      return { matched: true, reason: p.reason };
    }
  }

  for (const p of INJECTION_PATTERNS) {
    if (p.regex.test(rawUrl) || p.regex.test(decodedUrl)) {
      return { matched: true, reason: p.reason };
    }
  }

  return { matched: false, reason: null };
};

export const recordIpStrike = async (ip) => {
  const safeIp = String(ip || 'unknown');
  if (
    env.NODE_ENV !== 'test' &&
    redis?.status === 'ready' &&
    typeof redis.incr === 'function'
  ) {
    try {
      const key = `sec:strikes:${safeIp}`;
      const count = await redis.incr(key);
      if (count === 1 && typeof redis.expire === 'function') {
        await redis.expire(key, STRIKE_WINDOW_SECONDS);
      }
      return Number(count);
    } catch {
      // Fall back to in-memory strike counter
    }
  }

  const now = Date.now();
  const entry = memoryStrikeMap.get(safeIp);
  if (!entry || entry.expiresAt <= now) {
    memoryStrikeMap.set(safeIp, {
      count: 1,
      expiresAt: now + STRIKE_WINDOW_SECONDS * 1000,
    });
    return 1;
  }
  entry.count += 1;
  return entry.count;
};

export const clearSecurityLogBuffer = () => {
  recentLogsBuffer.length = 0;
  memoryStrikeMap.clear();
};

/**
 * Record structured security event to memory ring buffer, `logs/security.log`, and Winston logger.
 */
export const logSecurityEvent = async ({ event, req, status = 0, message = '', meta = {} }) => {
  const ip = getClientIp(req);
  const strikes = await recordIpStrike(ip);
  const isAlert = strikes >= SECURITY_ALERT_THRESHOLD || event === 'REFRESH_TOKEN_REUSE';
  const level = isAlert ? 'error' : 'warn';

  const entry = {
    timestamp: new Date().toISOString(),
    request_id: req?.requestId || getRequestId() || null,
    level,
    event,
    ip,
    method: req?.method || 'UNKNOWN',
    url: sanitizeUrl(req?.originalUrl || req?.url || '/'),
    status,
    user_agent: String(req?.headers?.['user-agent'] || '').slice(0, 200) || null,
    user_id: req?.user?.id || null,
    strikes_15m: strikes,
    ...(isAlert ? { alert: 'SUSPECTED_BRUTE_FORCE_OR_ABUSE' } : {}),
    message: String(message || event),
    ...meta,
  };

  recentLogsBuffer.push(entry);
  if (recentLogsBuffer.length > MAX_BUFFER_ENTRIES) {
    recentLogsBuffer.shift();
  }

  const secLogger = getFileSecurityLogger();
  if (secLogger) {
    secLogger.log(level, entry);
  }

  const logLine = `[SECURITY:${event}] ip=${entry.ip} strikes=${strikes} ${entry.method} ${entry.url} status=${status}${entry.alert ? ` ALERT=${entry.alert}` : ''} - ${entry.message}`;
  if (level === 'error') {
    logger.error(logLine);
  } else {
    logger.warn(logLine);
  }

  return entry;
};

const loadAllEntries = () => {
  if (env.NODE_ENV !== 'test' && fs.existsSync(SECURITY_LOG_PATH)) {
    try {
      const content = fs.readFileSync(SECURITY_LOG_PATH, 'utf-8');
      const parsed = content
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      if (parsed.length > 0) return parsed;
    } catch {
      // Fall back to ring buffer if file read fails
    }
  }
  return [...recentLogsBuffer];
};

export const readSecurityLogs = ({ limit = 50, event, ip, level } = {}) => {
  const clampedLimit = Math.min(MAX_BUFFER_ENTRIES, Math.max(1, Number(limit) || 50));
  let entries = loadAllEntries();

  if (event && String(event).trim()) {
    const targetEvent = String(event).trim().toUpperCase();
    entries = entries.filter((e) => String(e.event || '').toUpperCase() === targetEvent);
  }
  if (ip && String(ip).trim()) {
    const targetIp = String(ip).trim();
    entries = entries.filter((e) => e.ip === targetIp);
  }
  if (level && String(level).trim()) {
    const targetLevel = String(level).trim().toLowerCase();
    entries = entries.filter((e) => String(e.level || '').toLowerCase() === targetLevel);
  }

  return entries.slice(-clampedLimit).reverse();
};

export const getSecuritySummary = () => {
  const entries = loadAllEntries();
  const eventCounts = {};
  const ipMap = new Map();
  let alertCount = 0;

  for (const e of entries) {
    eventCounts[e.event] = (eventCounts[e.event] || 0) + 1;
    if (e.alert) alertCount += 1;

    const current = ipMap.get(e.ip) || {
      ip: e.ip,
      count: 0,
      last_seen: e.timestamp,
      last_event: e.event,
    };
    current.count += 1;
    current.last_seen = e.timestamp;
    current.last_event = e.event;
    ipMap.set(e.ip, current);
  }

  const topIps = [...ipMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    total_events: entries.length,
    alert_count: alertCount,
    event_counts: eventCounts,
    top_ips: topIps,
  };
};
