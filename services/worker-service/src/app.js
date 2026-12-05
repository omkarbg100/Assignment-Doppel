const express = require('express');
const mongoose = require('mongoose');
const NotificationLog = require('./models/NotificationLog');
const { RETRY_QUEUE_KEY } = require('./services/retryQueue');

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
      service: 'worker-service',
      status: healthy ? 'ok' : 'degraded',
      dependencies: {
        mongodb: mongoReady ? 'connected' : 'disconnected',
        redis: redisReady ? 'connected' : 'disconnected',
        kafka: kafkaReady ? 'connected' : 'disconnected',
      },
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/metrics', async (_req, res, next) => {
    try {
      const [sentTotal, pendingRetries, dlqCount] = await Promise.all([
        redisClient ? redisClient.get('metrics:notifications:sent_total') : '0',
        redisClient ? redisClient.zcard(RETRY_QUEUE_KEY) : 0,
        NotificationLog.countDocuments({ status: 'FAILED_DLQ' }),
      ]);

      res.json({
        success: true,
        data: {
          sentTotal: Number(sentTotal || 0),
          pendingRetries,
          dlqCount,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/dlq', async (_req, res, next) => {
    try {
      const failedItems = await NotificationLog.find({ status: 'FAILED_DLQ' })
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean();
      res.json({ success: true, data: failedItems });
    } catch (err) {
      next(err);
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
