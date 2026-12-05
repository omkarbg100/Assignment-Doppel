const NotificationLog = require('../models/NotificationLog');
const config = require('../config/env');

function redisIdempotencyKey(key) {
  return `idemp:notif:${key}`;
}

/**
 * Acquires processing ownership for an idempotency key across Redis and MongoDB.
 * Returns { proceed: true } if this event should be delivered, or { proceed: false, reason }
 * if it was already sent or is currently being processed.
 */
async function acquireDeliverySlot(redisClient, payload) {
  const key = payload.idempotencyKey;
  const rKey = redisIdempotencyKey(key);
  const attempt = payload.attempt || 1;

  // Fast-path check in Redis to short-circuit duplicate messages at 1M-user scale
  const existingState = await redisClient.get(rKey);
  if (existingState === 'SENT') {
    return { proceed: false, reason: 'ALREADY_SENT_REDIS' };
  }

  if (attempt === 1 && existingState === 'PROCESSING') {
    return { proceed: false, reason: 'IN_FLIGHT_REDIS' };
  }

  await redisClient.set(rKey, 'PROCESSING', 'EX', config.idempotencyTtlSeconds);

  // Persistent database check / upsert
  const existingDoc = await NotificationLog.findOne({ idempotencyKey: key });
  if (existingDoc) {
    if (existingDoc.status === 'SENT') {
      await redisClient.set(rKey, 'SENT', 'EX', config.idempotencyTtlSeconds);
      return { proceed: false, reason: 'ALREADY_SENT_DB' };
    }
    if (existingDoc.status === 'PROCESSING' && attempt === 1) {
      return { proceed: false, reason: 'IN_FLIGHT_DB' };
    }

    existingDoc.status = 'PROCESSING';
    existingDoc.attempts = attempt;
    await existingDoc.save();
    return { proceed: true, logDoc: existingDoc };
  }

  try {
    const created = await NotificationLog.create({
      idempotencyKey: key,
      reminderId: payload.reminderId,
      userId: payload.userId,
      title: payload.title,
      type: payload.type,
      amount: payload.amount,
      currency: payload.currency || 'USD',
      recipient: payload.recipient,
      billingCycle: payload.billingCycle,
      channels: payload.channels || ['email', 'push'],
      status: 'PROCESSING',
      attempts: attempt,
    });
    return { proceed: true, logDoc: created };
  } catch (err) {
    if (err.code === 11000) {
      return { proceed: false, reason: 'CONCURRENT_INSERT_DUPLICATE' };
    }
    throw err;
  }
}

async function markDelivered(redisClient, logDoc) {
  logDoc.status = 'SENT';
  logDoc.sentAt = new Date();
  logDoc.lastError = null;
  await logDoc.save();

  await redisClient.set(
    redisIdempotencyKey(logDoc.idempotencyKey),
    'SENT',
    'EX',
    config.idempotencyTtlSeconds
  );
}

async function markRetrying(redisClient, logDoc, errorMessage) {
  logDoc.status = 'RETRYING';
  logDoc.lastError = errorMessage;
  await logDoc.save();

  await redisClient.set(
    redisIdempotencyKey(logDoc.idempotencyKey),
    'RETRYING',
    'EX',
    config.idempotencyTtlSeconds
  );
}

module.exports = {
  redisIdempotencyKey,
  acquireDeliverySlot,
  markDelivered,
  markRetrying,
};
