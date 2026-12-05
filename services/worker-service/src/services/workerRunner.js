const { Kafka, Partitioners } = require('kafkajs');
const config = require('../config/env');
const logger = require('../utils/logger');
const NotificationLog = require('../models/NotificationLog');
const {
  computeBackoffMs,
  enqueueDelayedRetry,
  popReadyRetries,
} = require('./retryQueue');

async function routeRetryOrDlq({ payload, redisClient, producer }) {
  const attempt = payload.attempt || 2;

  if (attempt > config.maxRetryAttempts) {
    logger.error('Max retry attempts exceeded, moving job to DLQ', {
      idempotencyKey: payload.idempotencyKey,
      attempt,
      lastError: payload.lastError,
    });

    await NotificationLog.findOneAndUpdate(
      { idempotencyKey: payload.idempotencyKey },
      {
        $set: {
          status: 'FAILED_DLQ',
          attempts: attempt - 1,
          lastError: payload.lastError || 'Max retry attempts exceeded',
        },
      }
    );

    await redisClient.set(
      `idemp:notif:${payload.idempotencyKey}`,
      'FAILED_DLQ',
      'EX',
      86400
    );

    await producer.send({
      topic: config.topicNotificationDlq,
      messages: [
        {
          key: payload.userId,
          value: JSON.stringify({
            eventType: 'notification.dlq',
            timestamp: new Date().toISOString(),
            payload,
          }),
        },
      ],
    });
    return { action: 'dlq' };
  }

  const delayMs = computeBackoffMs(attempt, config.retryBaseDelayMs);
  const executeAt = Date.now() + delayMs;
  await enqueueDelayedRetry(redisClient, payload, executeAt);

  logger.info('Scheduled notification retry in Redis delayed queue', {
    idempotencyKey: payload.idempotencyKey,
    attempt,
    delayMs,
  });

  return { action: 'scheduled_retry', delayMs };
}

async function flushDueRetries({ redisClient, producer }) {
  const dueJobs = await popReadyRetries(redisClient, Date.now(), 50);
  if (dueJobs.length === 0) return 0;

  const messages = dueJobs.map((job) => ({
    key: job.userId,
    value: JSON.stringify({
      eventType: 'notification.dispatch',
      timestamp: new Date().toISOString(),
      payload: job,
    }),
  }));

  await producer.send({
    topic: config.topicNotificationJobs,
    messages,
  });

  logger.info('Re-dispatched delayed retry jobs to Kafka', { count: messages.length });
  return messages.length;
}

async function startWorker(redisClient) {
  const kafka = new Kafka({
    clientId: config.kafkaClientId,
    brokers: config.kafkaBrokers,
    retry: { initialRetryTime: 300, retries: 8 },
  });

  const producer = kafka.producer({ createPartitioner: Partitioners.DefaultPartitioner });
  const consumer = kafka.consumer({ groupId: config.kafkaGroupId });

  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: config.topicNotificationRetry, fromBeginning: false });
  await consumer.subscribe({ topic: config.topicNotificationSent, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      if (!message.value) return;
      try {
        const event = JSON.parse(message.value.toString());
        if (topic === config.topicNotificationSent) {
          await redisClient.incr('metrics:notifications:sent_total');
          return;
        }
        if (topic === config.topicNotificationRetry && event.payload?.idempotencyKey) {
          await routeRetryOrDlq({
            payload: event.payload,
            redisClient,
            producer,
          });
        }
      } catch (err) {
        logger.error('Worker failed handling Kafka event', { topic, error: err.message });
      }
    },
  });

  const timer = setInterval(async () => {
    try {
      await flushDueRetries({ redisClient, producer });
    } catch (err) {
      logger.error('Failed flushing delayed retry queue', { error: err.message });
    }
  }, config.workerPollIntervalMs);

  logger.info('Worker Kafka consumer and delayed retry loop running');

  return {
    async stop() {
      clearInterval(timer);
      await consumer.disconnect();
      await producer.disconnect();
    },
  };
}

module.exports = {
  routeRetryOrDlq,
  flushDueRetries,
  startWorker,
};
