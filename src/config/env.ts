import dotenv from 'dotenv';

dotenv.config();

export const env = {
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-calendarms-secret-change-in-production',
  cronSecret: process.env.CRON_SECRET || '',
  port: parseInt(process.env.PORT || '4000', 10),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  nodeEnv: process.env.NODE_ENV || 'development',
};
