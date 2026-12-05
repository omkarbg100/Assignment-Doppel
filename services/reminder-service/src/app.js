const express = require('express');
const mongoose = require('mongoose');
const { notFoundHandler, errorHandler } = require('./utils/errors');
const { isKafkaConnected } = require('./services/kafkaProducer');

function createApp({ redisClient, reminderRouter } = {}) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', async (_req, res) => {
    const mongoReady = mongoose.connection.readyState === 1;
    let redisReady = false;
    if (redisClient && redisClient.status === 'ready') {
      try {
        await redisClient.ping();
        redisReady = true;
      } catch (_err) {
        redisReady = false;
      }
    }

    const healthy = mongoReady && redisReady && isKafkaConnected();
    res.status(healthy ? 200 : 503).json({
      service: 'reminder-service',
      status: healthy ? 'ok' : 'degraded',
      dependencies: {
        mongodb: mongoReady ? 'connected' : 'disconnected',
        redis: redisReady ? 'connected' : 'disconnected',
        kafka: isKafkaConnected() ? 'connected' : 'disconnected',
      },
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  if (reminderRouter) {
    app.use('/', reminderRouter);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
