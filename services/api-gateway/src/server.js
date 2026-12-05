const Redis = require('ioredis');
const config = require('./config/env');
const logger = require('./utils/logger');
const { createApp } = require('./app');
const { createRateLimiter } = require('./middleware/rateLimiter');
const { createGatewayRouter } = require('./routes/gatewayRoutes');

async function start() {
  const redisClient = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: true,
  });
  redisClient.on('error', (err) => {
    logger.warn('Redis connection warning', { error: err.message });
  });

  await redisClient.connect();
  logger.info('Connected to Redis');

  const app = createApp({
    redisClient,
    rateLimiter: createRateLimiter(redisClient),
    gatewayRouter: createGatewayRouter(),
  });

  const server = app.listen(config.port, () => {
    logger.info(`api-gateway listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down api-gateway`);
    server.close(async () => {
      await redisClient.quit();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) {
  start().catch((err) => {
    logger.error('Failed to start api-gateway', { error: err.message });
    process.exit(1);
  });
}

module.exports = { start };
