import 'dotenv/config';

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT) || 5000,
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  FRONTEND_URL: (process.env.FRONTEND_URL || 'https://bilikkucing.com').replace(/\/+$/, ''),

  DB: {
    HOST: process.env.DB_HOST || '127.0.0.1',
    PORT: Number(process.env.DB_PORT) || 5432,
    USER: process.env.DB_USER || 'postgres',
    PASSWORD: process.env.DB_PASSWORD || 'postgres',
    NAME: process.env.DB_NAME || 'capstone_db',
    SSL: process.env.DB_SSL === 'true',
  },

  REDIS: {
    HOST: process.env.REDIS_HOST || '127.0.0.1',
    PORT: Number(process.env.REDIS_PORT) || 6379,
    PASSWORD: process.env.REDIS_PASSWORD || undefined,
  },

  JWT: {
    SECRET: process.env.JWT_SECRET || 'supersecretjwtsecretkeyreplaceinproduction123!',
    EXPIRES_IN: process.env.JWT_EXPIRES_IN || '15m',
    REFRESH_SECRET:
      process.env.JWT_REFRESH_SECRET || 'supersecretrefreshsecretkeyreplaceinproduction456!',
    REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  GOOGLE: {
    CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
    CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
    CALLBACK_URL:
      process.env.GOOGLE_CALLBACK_URL ||
      'http://localhost:5000/api/v1/auth/google/callback',
  },

  CLOUDINARY: {
    CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
    API_KEY: process.env.CLOUDINARY_API_KEY || '',
    API_SECRET: process.env.CLOUDINARY_API_SECRET || '',
  },

  SMTP: {
    HOST: process.env.SMTP_HOST || 'smtp.gmail.com',
    PORT: Number(process.env.SMTP_PORT) || 587,
    USER: process.env.SMTP_USER || '',
    PASS: process.env.SMTP_PASS || '',
    FROM: process.env.SMTP_FROM || '"Bilik Kucing - Cat Cafe & Eatery" <no-reply@bilikkucing.com>',
  },

  RATE_LIMIT: {
    GLOBAL_WINDOW_MINUTES: Number(process.env.RATE_LIMIT_GLOBAL_WINDOW_MINUTES) || 15,
    GLOBAL_MAX: Number(process.env.RATE_LIMIT_GLOBAL_MAX) || 300,
    AUTH_WINDOW_MINUTES: Number(process.env.RATE_LIMIT_AUTH_WINDOW_MINUTES) || 15,
    AUTH_MAX: Number(process.env.RATE_LIMIT_AUTH_MAX) || 10,
  },

  RAG: {
    WEBHOOK_URL: process.env.NODE_ENV === 'test' ? '' : process.env.RAG_WEBHOOK_URL || '',
    WEBHOOK_SECRET: process.env.RAG_WEBHOOK_SECRET || '',
    INBOUND_TOKEN: process.env.CHATBOT_INBOUND_TOKEN || '',
  },

  AI_MODEL: {
    CAT_WEBHOOK_URL: process.env.AI_CAT_WEBHOOK_URL || '',
    RECOMMENDATION_URL: process.env.AI_RECOMMENDATION_URL || '',
    WEBHOOK_SECRET: process.env.AI_WEBHOOK_SECRET || '',
    INBOUND_TOKEN: process.env.AI_MODEL_INBOUND_TOKEN || '',
    TIMEOUT_MS: Number(process.env.AI_MODEL_TIMEOUT_MS) || 10000,
  },

  SENTIMENT: {
    BASE_URL: (process.env.SENTIMENT_BASE_URL || '').replace(/\/predict\/?$/i, '').replace(/\/+$/, ''),
    API_KEY: process.env.SENTIMENT_API_KEY || '',
    API_KEY_HEADER: process.env.SENTIMENT_API_KEY_HEADER || 'X-API-Key',
    TIMEOUT_MS: Number(process.env.SENTIMENT_TIMEOUT_MS) || 10000,
  },

  MODEL_REVIEW_SENTIMENT: {
    BASE_URL: (process.env.MODEL_REVIEW_SENTIMENT_BASE_URL || '').replace(/\/predict\/?$/i, '').replace(/\/+$/, ''),
    API_KEY: process.env.MODEL_REVIEW_SENTIMENT_API_KEY || '',
    API_KEY_HEADER: process.env.MODEL_REVIEW_SENTIMENT_API_KEY_HEADER || 'X-Sentiment-Key',
    TIMEOUT_MS: Number(process.env.MODEL_REVIEW_SENTIMENT_TIMEOUT_MS) || 10000,
  },

  WA_WEBHOOK: {
    URL:
      process.env.NODE_ENV === 'test'
        ? ''
        : (process.env.WA_WEBHOOK_URL || '').replace(/\/+$/, ''),
    SECRET: process.env.WA_WEBHOOK_SECRET || '',
    TIMEOUT_MS: Number(process.env.WA_WEBHOOK_TIMEOUT_MS) || 8000,
  },
};

