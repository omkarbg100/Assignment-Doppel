const mongoose = require('mongoose');
const Redis = require('ioredis');
const config = require('./config/env');
const logger = require('./utils/logger');
const { createApp } = require('./app');
const { startNotificationConsumer } = require('./services/kafkaConsumer');

async function start() {
  await mongoose.connect(config.mongoUri, {
    maxPoolSize: 25,
    serverSelectionTimeoutMS: 5000,
  });
  logger.info('Connected to MongoDB');

  const redisClient = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: true,
  });
  redisClient.on('error', (err) => logger.warn('Redis warning', { error: err.message }));
  await redisClient.connect();
  logger.info('Connected to Redis');

  let kafkaConnected = false;
  const kafkaHandle = await startNotificationConsumer(redisClient);
  kafkaConnected = true;

  const app = createApp({
    redisClient,
    isKafkaConnected: () => kafkaConnected,
  });

  const server = app.listen(config.port, () => {
    logger.info(`notification-service listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down notification-service`);
    server.close(async () => {
      kafkaConnected = false;
      await kafkaHandle.disconnect();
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
    logger.error('Failed to start notification-service', { error: err.message });
    process.exit(1);
  });
}

module.exports = { start };
