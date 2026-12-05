const config = require('../config/env');
const logger = require('../utils/logger');

/**
 * Resolves user preferences from Redis cache first, falling back to user-service HTTP API.
 */
async function resolveUserProfile(redisClient, userId) {
  try {
    const cached = await redisClient.get(`user:profile:${userId}`);
    if (cached) return JSON.parse(cached);
  } catch (err) {
    logger.warn('Failed reading user profile cache', { userId, error: err.message });
  }

  try {
    const res = await fetch(`${config.userServiceUrl}/internal/users/${userId}`, {
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const json = await res.json();
      return json.data || null;
    }
  } catch (err) {
    logger.warn('Failed fetching user profile from user-service', {
      userId,
      error: err.message,
    });
  }
  return null;
}

/**
 * Simulates dispatching payment reminder notifications across configured channels.
 * Supports deterministic failure simulation when recipient contains "fail@" or via SIMULATE_FAILURE_RATE.
 */
async function sendSimulatedNotification(payload, userProfile, failureRate = config.simulateFailureRate) {
  if (
    typeof payload.recipient === 'string' &&
    payload.recipient.toLowerCase().includes('fail@')
  ) {
    throw new Error('Simulated downstream notification provider failure for fail@ recipient');
  }

  if (failureRate > 0 && Math.random() < failureRate) {
    throw new Error('Simulated transient notification provider timeout');
  }

  const enabledPrefs = userProfile?.notificationPreferences || {
    email: true,
    push: true,
    sms: false,
  };

  const activeChannels = (payload.channels || ['email', 'push']).filter(
    (ch) => enabledPrefs[ch] !== false
  );

  const deliveredChannels = activeChannels.length > 0 ? activeChannels : ['email'];

  logger.info('Simulated notification delivered', {
    idempotencyKey: payload.idempotencyKey,
    userId: payload.userId,
    reminderId: payload.reminderId,
    type: payload.type,
    amount: payload.amount,
    currency: payload.currency,
    recipient: payload.recipient,
    channels: deliveredChannels,
    targetEmail: userProfile?.email || 'unknown',
  });

  return { deliveredChannels };
}

module.exports = {
  resolveUserProfile,
  sendSimulatedNotification,
};
