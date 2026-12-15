import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import routes from './routes/index.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { notFound } from './middlewares/notFound.middleware.js';
import { errorHandler } from './middlewares/errorHandler.middleware.js';
import { requestIdMiddleware } from './middlewares/requestId.middleware.js';
import { globalLimiter } from './middlewares/rateLimiter.middleware.js';
import { securityMonitor } from './middlewares/securityMonitor.middleware.js';

const app = express();

// Trust reverse proxy (Docker, Nginx, Heroku, etc.)
app.set('trust proxy', 1);

// Request ID Correlation
app.use(requestIdMiddleware);

export const parseCorsOrigin = (raw) => {
  if (!raw || raw.trim() === '*') return true;
  const origins = raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (origins.length === 0) return true;
  return origins.length === 1 ? origins[0] : origins;
};

// Security Middlewares
app.use(helmet());
app.use(
  cors({
    origin: parseCorsOrigin(env.CORS_ORIGIN),
    credentials: true,
    exposedHeaders: ['X-Request-Id'],
  })
);

// Body & Cookie Parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Passive Security Probe Tracker
app.use(securityMonitor);

// HTTP Request Logger
morgan.token('req-id', (req) => req.requestId || '-');
const morganStream = {
  write: (message) => logger.info(message.trim()),
};
const morganFormat =
  env.NODE_ENV === 'production'
    ? 'req=:req-id :remote-addr - :remote-user [:date[clf]] ":method :url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent"'
    : 'req=:req-id :remote-addr :method :url :status :response-time ms';
app.use(morgan(morganFormat, { stream: morganStream }));

// Base API route
app.get('/', (req, res) => {
  res.json({
    name: 'Capstone REST API',
    version: '1.0.0',
    documentation: '/api/v1/health',
  });
});

// Register API Routes with Global Rate Limiting
app.use('/api/v1', globalLimiter, routes);

// 404 Handler
app.use(notFound);

// Centralized Error Handler
app.use(errorHandler);

export default app;

