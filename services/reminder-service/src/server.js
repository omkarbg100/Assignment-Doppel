const mongoose = require('mongoose');
const config = require('./config/env');
const logger = require('./utils/logger');
const { createApp } = require('./app');
const { getRedisClient } = require('./services/redisCache');
const { initKafkaProducer, disconnectKafkaProducer } = require('./services/kafkaProducer');
const { createReminderRouter } = require('./routes/reminderRoutes');

async function start() {
  await mongoose.connect(config.mongoUri, {
    maxPoolSize: 30,
    serverSelectionTimeoutMS: 5000,
  });
  logger.info('Connected to MongoDB');

  const redisClient = getRedisClient();
  await redisClient.connect();
  logger.info('Connected to Redis');

  await initKafkaProducer();

  const app = createApp({
    redisClient,
    reminderRouter: createReminderRouter(),
  });

  const server = app.listen(config.port, () => {
    logger.info(`reminder-service listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down reminder-service`);
    server.close(async () => {
      await disconnectKafkaProducer();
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
    logger.error('Failed to start reminder-service', { error: err.message });
    process.exit(1);
  });
}

module.exports = { start };
