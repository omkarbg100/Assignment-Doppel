require('dotenv').config();

const config = {
  serviceName: 'api-gateway',
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.API_GATEWAY_PORT || process.env.PORT || '3000', 10),
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
  rateLimitWindowSeconds: parseInt(process.env.RATE_LIMIT_WINDOW_SECONDS || '60', 10),
  rateLimitMaxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  services: {
    user: process.env.USER_SERVICE_URL || 'http://localhost:3001',
    reminder: process.env.REMINDER_SERVICE_URL || 'http://localhost:3002',
    notification: process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3004',
  },
  requestTimeoutMs: parseInt(process.env.GATEWAY_TIMEOUT_MS || '10000', 10),
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = config;
