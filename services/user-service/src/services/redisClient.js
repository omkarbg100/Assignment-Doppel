const Redis = require('ioredis');
const config = require('../config/env');
const logger = require('../utils/logger');

let client = null;

function getRedisClient() {
  if (!client) {
    client = new Redis(config.redisUrl, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    client.on('error', (err) => {
      logger.warn('Redis connection warning', { error: err.message });
    });
  }
  return client;
}

function profileCacheKey(userId) {
  return `user:profile:${userId}`;
}

async function getCachedProfile(userId, redis = getRedisClient()) {
  try {
    if (!redis || redis.status !== 'ready') return null;
    const raw = await redis.get(profileCacheKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logger.warn('Failed reading user profile cache', { userId, error: err.message });
    return null;
  }
}

async function setCachedProfile(profile, redis = getRedisClient()) {
  try {
    if (!redis || redis.status !== 'ready' || !profile?.id) return;
    await redis.set(
      profileCacheKey(profile.id),
      JSON.stringify(profile),
      'EX',
      config.profileTtlSeconds
    );
  } catch (err) {
    logger.warn('Failed writing user profile cache', { userId: profile?.id, error: err.message });
  }
}

async function invalidateCachedProfile(userId, redis = getRedisClient()) {
  try {
    if (!redis || redis.status !== 'ready') return;
    await redis.del(profileCacheKey(userId));
  } catch (err) {
    logger.warn('Failed invalidating user profile cache', { userId, error: err.message });
  }
}

module.exports = {
  getRedisClient,
  profileCacheKey,
  getCachedProfile,
  setCachedProfile,
  invalidateCachedProfile,
};
