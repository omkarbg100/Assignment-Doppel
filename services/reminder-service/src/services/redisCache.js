const Redis = require('ioredis');
const config = require('../config/env');
const logger = require('../utils/logger');

let client = null;
const DUE_SCHEDULE_ZSET = 'reminders:due_schedule';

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

function reminderCacheKey(reminderId) {
  return `reminder:item:${reminderId}`;
}

async function getCachedReminder(reminderId, redis = getRedisClient()) {
  try {
    if (!redis || redis.status !== 'ready') return null;
    const raw = await redis.get(reminderCacheKey(reminderId));
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logger.warn('Failed reading reminder cache', { reminderId, error: err.message });
    return null;
  }
}

async function setCachedReminder(reminder, redis = getRedisClient()) {
  try {
    if (!redis || redis.status !== 'ready' || !reminder?._id) return;
    await redis.set(
      reminderCacheKey(reminder._id.toString()),
      JSON.stringify(reminder),
      'EX',
      config.reminderTtlSeconds
    );
  } catch (err) {
    logger.warn('Failed writing reminder cache', { error: err.message });
  }
}

async function syncReminderScheduleIndex(reminder, redis = getRedisClient()) {
  try {
    if (!redis || redis.status !== 'ready' || !reminder?._id) return;
    const id = reminder._id.toString();
    if (reminder.isActive && reminder.nextRunAt) {
      const score = new Date(reminder.nextRunAt).getTime();
      await redis.zadd(DUE_SCHEDULE_ZSET, score, id);
    } else {
      await redis.zrem(DUE_SCHEDULE_ZSET, id);
    }
  } catch (err) {
    logger.warn('Failed syncing Redis due schedule', { error: err.message });
  }
}

async function removeReminderFromCache(reminderId, redis = getRedisClient()) {
  try {
    if (!redis || redis.status !== 'ready') return;
    await redis.del(reminderCacheKey(reminderId));
    await redis.zrem(DUE_SCHEDULE_ZSET, reminderId);
  } catch (err) {
    logger.warn('Failed removing reminder from cache', { reminderId, error: err.message });
  }
}

module.exports = {
  DUE_SCHEDULE_ZSET,
  getRedisClient,
  reminderCacheKey,
  getCachedReminder,
  setCachedReminder,
  syncReminderScheduleIndex,
  removeReminderFromCache,
};
