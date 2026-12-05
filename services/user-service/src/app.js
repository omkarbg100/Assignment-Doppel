const express = require('express');
const mongoose = require('mongoose');
const { notFoundHandler, errorHandler } = require('./utils/errors');

function createApp({ redisClient, userRouter } = {}) {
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

    const healthy = mongoReady && (!redisClient || redisReady);
    res.status(healthy ? 200 : 503).json({
      service: 'user-service',
      status: healthy ? 'ok' : 'degraded',
      dependencies: {
        mongodb: mongoReady ? 'connected' : 'disconnected',
        redis: redisClient ? (redisReady ? 'connected' : 'disconnected') : 'not_configured',
      },
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  if (userRouter) {
    app.use('/', userRouter);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
