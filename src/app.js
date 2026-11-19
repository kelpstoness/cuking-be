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
import { globalLimiter } from './middlewares/rateLimiter.middleware.js';

const app = express();

// Trust reverse proxy (Docker, Nginx, Heroku, etc.)
app.set('trust proxy', 1);

// Security Middlewares
app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN,
    credentials: true,
  })
);

// Body & Cookie Parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// HTTP Request Logger
const morganStream = {
  write: (message) => logger.info(message.trim()),
};
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev', { stream: morganStream }));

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

