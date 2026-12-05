const Reminder = require('../models/Reminder');
const config = require('../config/env');
const logger = require('../utils/logger');
const { advanceToNextMonth, formatBillingCycle } = require('../utils/recurrence');
const { acquireLock, releaseLock, claimCycleSlot } = require('./redisLock');

const POLL_LOCK_KEY = 'lock:scheduler:poll';
const DUE_SCHEDULE_ZSET = 'reminders:due_schedule';

/**
 * Builds deterministic idempotency key for a reminder billing cycle.
 */
function buildIdempotencyKey(reminderId, billingCycle) {
  return `notif:${reminderId}:${billingCycle}`;
}

/**
 * Scans due reminders in batches, claims each billing cycle idempotently in Redis,
 * advances the reminder's nextRunAt in MongoDB, and publishes notification jobs to Kafka.
 */
async function runSchedulerCycle({ redisClient, producer, now = new Date() }) {
  const stats = { scanned: 0, dispatched: 0, skippedDuplicate: 0, lockAcquired: false };

  const lockToken = await acquireLock(redisClient, POLL_LOCK_KEY, config.lockTtlMs);
  if (!lockToken) {
    logger.debug('Scheduler poll skipped; another replica holds the lock');
    return stats;
  }

  stats.lockAcquired = true;

  try {
    const dueReminders = await Reminder.find({
      isActive: true,
      nextRunAt: { $lte: now },
    })
      .sort({ nextRunAt: 1 })
      .limit(config.batchSize);

    stats.scanned = dueReminders.length;

    const kafkaMessages = [];

    for (const reminder of dueReminders) {
      const reminderId = reminder._id.toString();
      const billingCycle = formatBillingCycle(reminder.nextDueDate);
      const claimed = await claimCycleSlot(redisClient, reminderId, billingCycle);

      if (!claimed) {
        stats.skippedDuplicate += 1;
        continue;
      }

      const { nextDueDate, nextRunAt } = advanceToNextMonth(
        reminder.dueDay,
        reminder.advanceNoticeDays,
        reminder.nextDueDate
      );

      // Optimistic guard ensures only one writer advances this cycle
      const updated = await Reminder.findOneAndUpdate(
        { _id: reminder._id, nextRunAt: { $lte: now } },
        {
          $set: {
            lastNotifiedCycle: billingCycle,
            nextDueDate,
            nextRunAt,
          },
        },
        { new: true }
      );

      if (!updated) {
        stats.skippedDuplicate += 1;
        continue;
      }

      await redisClient.zadd(DUE_SCHEDULE_ZSET, nextRunAt.getTime(), reminderId);

      const idempotencyKey = buildIdempotencyKey(reminderId, billingCycle);
      kafkaMessages.push({
        key: reminder.userId,
        value: JSON.stringify({
          eventType: 'notification.dispatch',
          timestamp: new Date().toISOString(),
          payload: {
            idempotencyKey,
            reminderId,
            userId: reminder.userId,
            title: reminder.title,
            type: reminder.type,
            amount: reminder.amount,
            currency: reminder.currency,
            category: reminder.category,
            recipient: reminder.recipient,
            dueDate: reminder.nextDueDate,
            billingCycle,
            channels: reminder.channels,
            attempt: 1,
          },
        }),
      });
    }

    if (kafkaMessages.length > 0) {
      await producer.send({
        topic: config.topicNotificationJobs,
        messages: kafkaMessages,
      });
      stats.dispatched = kafkaMessages.length;
    }

    if (stats.scanned > 0) {
      logger.info('Completed scheduler poll cycle', stats);
    }

    return stats;
  } finally {
    await releaseLock(redisClient, POLL_LOCK_KEY, lockToken);
  }
}

module.exports = {
  buildIdempotencyKey,
  runSchedulerCycle,
};
