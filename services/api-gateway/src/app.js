const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { requestContext } = require('./middleware/requestContext');
const { notFoundHandler, errorHandler } = require('./utils/errors');

function createApp({ redisClient, rateLimiter, gatewayRouter } = {}) {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(requestContext);

  app.get('/health', async (_req, res) => {
    let redisReady = false;
    if (redisClient && redisClient.status === 'ready') {
      try {
        await redisClient.ping();
        redisReady = true;
      } catch (_err) {
        redisReady = false;
      }
    }

    res.status(redisReady || !redisClient ? 200 : 503).json({
      service: 'api-gateway',
      status: redisReady || !redisClient ? 'ok' : 'degraded',
      dependencies: {
        redis: redisClient ? (redisReady ? 'connected' : 'disconnected') : 'not_configured',
      },
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  if (rateLimiter) {
    app.use('/api', rateLimiter);
  }

  if (gatewayRouter) {
    app.use('/api', gatewayRouter);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
