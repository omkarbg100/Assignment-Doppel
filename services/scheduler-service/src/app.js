const express = require('express');
const mongoose = require('mongoose');

function createApp({ redisClient, getStats, triggerPollNow, isKafkaConnected } = {}) {
  const app = express();
  app.use(express.json());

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

    const kafkaReady = isKafkaConnected ? isKafkaConnected() : false;
    const healthy = mongoReady && redisReady && kafkaReady;

    res.status(healthy ? 200 : 503).json({
      service: 'scheduler-service',
      status: healthy ? 'ok' : 'degraded',
      dependencies: {
        mongodb: mongoReady ? 'connected' : 'disconnected',
        redis: redisReady ? 'connected' : 'disconnected',
        kafka: kafkaReady ? 'connected' : 'disconnected',
      },
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/status', (_req, res) => {
    res.json({
      service: 'scheduler-service',
      lastRun: getStats ? getStats() : null,
    });
  });

  app.post('/internal/poll', async (_req, res, next) => {
    try {
      const stats = await triggerPollNow();
      res.json({ success: true, data: stats });
    } catch (err) {
      next(err);
    }
  });

  return app;
}

module.exports = { createApp };
