const { Kafka, Partitioners } = require('kafkajs');
const config = require('../config/env');
const logger = require('../utils/logger');
const {
  acquireDeliverySlot,
  markDelivered,
  markRetrying,
} = require('./idempotency');
const {
  resolveUserProfile,
  sendSimulatedNotification,
} = require('./deliverySimulator');

async function handleNotificationEvent({ payload, redisClient, producer }) {
  const { idempotencyKey, userId } = payload;

  const slot = await acquireDeliverySlot(redisClient, payload);
  if (!slot.proceed) {
    logger.info('Duplicate notification skipped via idempotency guard', {
      idempotencyKey,
      reason: slot.reason,
    });
    return { status: 'skipped', reason: slot.reason };
  }

  try {
    const userProfile = await resolveUserProfile(redisClient, userId);
    const result = await sendSimulatedNotification(payload, userProfile);
    await markDelivered(redisClient, slot.logDoc);

    await producer.send({
      topic: config.topicNotificationSent,
      messages: [
        {
          key: userId,
          value: JSON.stringify({
            eventType: 'notification.sent',
            timestamp: new Date().toISOString(),
            payload: {
              idempotencyKey,
              reminderId: payload.reminderId,
              userId,
              channels: result.deliveredChannels,
            },
          }),
        },
      ],
    });

    return { status: 'sent', channels: result.deliveredChannels };
  } catch (err) {
    logger.warn('Notification delivery failed, forwarding to retry queue', {
      idempotencyKey,
      attempt: payload.attempt || 1,
      error: err.message,
    });

    await markRetrying(redisClient, slot.logDoc, err.message);

    await producer.send({
      topic: config.topicNotificationRetry,
      messages: [
        {
          key: userId,
          value: JSON.stringify({
            eventType: 'notification.retry',
            timestamp: new Date().toISOString(),
            payload: {
              ...payload,
              attempt: (payload.attempt || 1) + 1,
              lastError: err.message,
            },
          }),
        },
      ],
    });

    return { status: 'retrying', error: err.message };
  }
}

async function startNotificationConsumer(redisClient) {
  const kafka = new Kafka({
    clientId: config.kafkaClientId,
    brokers: config.kafkaBrokers,
    retry: { initialRetryTime: 300, retries: 8 },
  });

  const producer = kafka.producer({ createPartitioner: Partitioners.DefaultPartitioner });
  const consumer = kafka.consumer({ groupId: config.kafkaGroupId });

  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: config.topicNotificationJobs, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ message }) => {
      if (!message.value) return;
      try {
        const event = JSON.parse(message.value.toString());
        if (!event.payload?.idempotencyKey) {
          logger.warn('Ignoring malformed notification event without idempotencyKey');
          return;
        }
        await handleNotificationEvent({
          payload: event.payload,
          redisClient,
          producer,
        });
      } catch (err) {
        logger.error('Error processing Kafka notification message', {
          error: err.message,
        });
      }
    },
  });

  logger.info('Notification Kafka consumer running', {
    topic: config.topicNotificationJobs,
    groupId: config.kafkaGroupId,
  });

  return {
    async disconnect() {
      await consumer.disconnect();
      await producer.disconnect();
    },
  };
}

module.exports = {
  handleNotificationEvent,
  startNotificationConsumer,
};
