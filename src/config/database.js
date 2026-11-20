import knex from 'knex';
import knexConfig from '../../knexfile.js';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const environment = env.NODE_ENV || 'development';
const config = knexConfig[environment] || knexConfig.development;

export const db = knex(config);

export const checkDbConnection = async () => {
  try {
    await db.raw('SELECT 1');
    logger.info('Database connection established successfully');
    return true;
  } catch (error) {
    logger.error(`Database connection failed: ${error.message}`);
    return false;
  }
};

