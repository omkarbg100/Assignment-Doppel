const mongoose = require('mongoose');
const config = require('./config/env');
const logger = require('./utils/logger');
const { createApp } = require('./app');
const { getRedisClient } = require('./services/redisClient');
const { createUserRouter } = require('./routes/userRoutes');

async function start() {
  await mongoose.connect(config.mongoUri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 5000,
  });
  logger.info('Connected to MongoDB');

  const redisClient = getRedisClient();
  await redisClient.connect();
  logger.info('Connected to Redis');

  const app = createApp({
    redisClient,
    userRouter: createUserRouter(),
  });

  const server = app.listen(config.port, () => {
    logger.info(`user-service listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down user-service`);
    server.close(async () => {
      await redisClient.quit();
      await mongoose.disconnect();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) {
  start().catch((err) => {
    logger.error('Failed to start user-service', { error: err.message });
    process.exit(1);
  });
}

module.exports = { start };
