import app from './app.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { db, checkDbConnection } from './config/database.js';
import { redis, checkRedisConnection } from './config/redis.js';
import {
  initNotificationQueues,
  closeNotificationQueues,
} from './queues/notification.queue.js';

const startServer = async () => {
  try {
    // Verify connections (non-blocking for fast boot, but logged)
    checkDbConnection();
    checkRedisConnection().then((ok) => {
      if (ok) {
        initNotificationQueues();
      }
    });

    const server = app.listen(env.PORT, () => {
      logger.info(`Server running in [${env.NODE_ENV}] mode on port ${env.PORT}`);
      logger.info(`Health check available at: http://localhost:${env.PORT}/api/v1/health`);
    });

    // Graceful Shutdown
    const shutdown = async (signal) => {
      logger.info(`Received ${signal}. Gracefully shutting down...`);

      server.close(async () => {
        logger.info('HTTP server closed.');

        try {
          await closeNotificationQueues();
        } catch (queueErr) {
          logger.error('Error closing notification queues:', queueErr.message);
        }

        try {
          await db.destroy();
          logger.info('PostgreSQL connection closed.');
        } catch (dbErr) {
          logger.error('Error closing database connection:', dbErr.message);
        }

        try {
          if (redis.status !== 'end') {
            await redis.quit();
            logger.info('Redis connection closed.');
          }
        } catch (redisErr) {
          logger.error('Error closing Redis connection:', redisErr.message);
        }

        process.exit(0);
      });

      // Force exit after 10s if not shut down gracefully
      setTimeout(() => {
        logger.error('Forceful shutdown after timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    logger.error('Error starting server:', error);
    process.exit(1);
  }
};

startServer();

