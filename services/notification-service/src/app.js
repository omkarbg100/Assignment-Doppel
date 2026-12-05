const express = require('express');
const mongoose = require('mongoose');
const NotificationLog = require('./models/NotificationLog');

function createApp({ redisClient, isKafkaConnected } = {}) {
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
      service: 'notification-service',
      status: healthy ? 'ok' : 'degraded',
      dependencies: {
        mongodb: mongoReady ? 'connected' : 'disconnected',
        redis: redisReady ? 'connected' : 'disconnected',
        kafka: kafkaReady ? 'connected' : 'disconnected',
      },
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/notifications', async (req, res, next) => {
    try {
      const userId = req.headers['x-user-id'];
      if (!userId) {
        return res.status(401).json({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Missing authenticated user context' },
        });
      }

      const limit = Math.min(parseInt(req.query.limit || '20', 10), 100);
      const logs = await NotificationLog.find({ userId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();

      return res.json({ success: true, data: logs });
    } catch (err) {
      return next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: err.message || 'Internal server error' },
    });
  });

  return app;
}

module.exports = { createApp };
