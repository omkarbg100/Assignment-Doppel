const config = require('../config/env');
const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');

/**
 * Redis-backed fixed-window rate limiter keyed by authenticated userId or IP.
 * Fails open if Redis is temporarily unavailable so gateway traffic is not blocked.
 */
function createRateLimiter(redisClient) {
  const windowSeconds = config.rateLimitWindowSeconds;
  const maxRequests = config.rateLimitMaxRequests;

  return async function rateLimiter(req, res, next) {
    if (!redisClient || redisClient.status !== 'ready') {
      return next();
    }

    try {
      const subject = req.user?.id ? `user:${req.user.id}` : `ip:${req.ip || 'unknown'}`;
      const windowBucket = Math.floor(Date.now() / (windowSeconds * 1000));
      const key = `ratelimit:${subject}:${windowBucket}`;

      const currentCount = await redisClient.incr(key);
      if (currentCount === 1) {
        await redisClient.expire(key, windowSeconds);
      }

      const remaining = Math.max(0, maxRequests - currentCount);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));

      if (currentCount > maxRequests) {
        res.setHeader('Retry-After', String(windowSeconds));
        return next(
          new AppError(429, 'Too many requests, please slow down', 'RATE_LIMIT_EXCEEDED')
        );
      }

      return next();
    } catch (err) {
      logger.warn('Rate limiter bypassed due to Redis error', { error: err.message });
      return next();
    }
  };
}

module.exports = { createRateLimiter };
