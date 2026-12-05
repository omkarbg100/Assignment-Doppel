const mongoose = require('mongoose');
const config = require('./config/env');
const logger = require('./utils/logger');
const { createApp } = require('./app');

async function start() {
  await mongoose.connect(config.mongoUri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 5000,
  });
  logger.info('Connected to MongoDB');

  const app = createApp();
  const server = app.listen(config.port, () => {
    logger.info(`user-service listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down user-service`);
    server.close(async () => {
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
