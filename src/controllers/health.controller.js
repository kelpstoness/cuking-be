import { checkDbConnection } from '../config/database.js';
import { checkRedisConnection } from '../config/redis.js';
import { checkWaWebhookHealth } from '../utils/waWebhook.js';
import { checkAiServicesHealth } from '../utils/aiHealth.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class HealthController {
  static async check(req, res) {
    const [dbHealthy, redisHealthy, waWebhookHealth, aiServicesHealth] = await Promise.all([
      checkDbConnection(),
      checkRedisConnection(),
      checkWaWebhookHealth(),
      checkAiServicesHealth(),
    ]);

    const isHealthy = dbHealthy && redisHealthy;
    const statusCode = isHealthy ? HttpStatus.OK : HttpStatus.INTERNAL_SERVER_ERROR;

    return ApiResponse.success(
      res,
      isHealthy ? 'All services operational' : 'One or more services degraded',
      {
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        services: {
          database: dbHealthy ? 'connected' : 'disconnected',
          redis: redisHealthy ? 'connected' : 'disconnected',
          whatsapp_webhook: waWebhookHealth,
          ...aiServicesHealth,
        },
      },
      statusCode
    );
  }
}

