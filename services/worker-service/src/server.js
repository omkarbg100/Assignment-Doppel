const mongoose = require('mongoose');
const Redis = require('ioredis');
const config = require('./config/env');
const logger = require('./utils/logger');
const { createApp } = require('./app');
const { startWorker } = require('./services/workerRunner');

async function start() {
  await mongoose.connect(config.mongoUri, {
    maxPoolSize: 20,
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
  const workerHandle = await startWorker(redisClient);
  kafkaConnected = true;

  const app = createApp({
    redisClient,
    isKafkaConnected: () => kafkaConnected,
  });

  const server = app.listen(config.port, () => {
    logger.info(`worker-service listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down worker-service`);
    server.close(async () => {
      kafkaConnected = false;
      await workerHandle.stop();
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
    logger.error('Failed to start worker-service', { error: err.message });
    process.exit(1);
  });
}

module.exports = { start };
