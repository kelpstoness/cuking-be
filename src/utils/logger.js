import { AsyncLocalStorage } from 'async_hooks';
import winston from 'winston';
import { env } from '../config/env.js';

const { combine, timestamp, printf, colorize, json } = winston.format;

export const requestContext = new AsyncLocalStorage();

export const getRequestId = () => requestContext.getStore()?.requestId || null;

const injectRequestId = winston.format((info) => {
  const requestId = info.request_id || getRequestId();
  if (requestId) {
    info.request_id = requestId;
  }
  return info;
});

const consoleFormat = printf(({ level, message, timestamp, stack, request_id }) => {
  const reqTag = request_id ? ` [req:${request_id}]` : '';
  return `${timestamp} [${level}]${reqTag}: ${stack || message}`;
});

export const logger = winston.createLogger({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: combine(
    injectRequestId(),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    env.NODE_ENV === 'production' ? json() : combine(colorize(), consoleFormat)
  ),
  transports: [new winston.transports.Console()],
});

