require('dotenv').config();

const config = {
  serviceName: 'worker-service',
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.WORKER_SERVICE_PORT || process.env.PORT || '3005', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/reminder_system',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  kafkaBrokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
  kafkaClientId: `${process.env.KAFKA_CLIENT_ID || 'reminder-platform'}-worker`,
  kafkaGroupId: 'worker-service-group',
  topicNotificationJobs: process.env.KAFKA_TOPIC_NOTIFICATION_JOBS || 'notification-jobs',
  topicNotificationRetry: process.env.KAFKA_TOPIC_NOTIFICATION_RETRY || 'notification-retry',
  topicNotificationDlq: process.env.KAFKA_TOPIC_NOTIFICATION_DLQ || 'notification-dlq',
  topicNotificationSent: process.env.KAFKA_TOPIC_NOTIFICATION_SENT || 'notification-sent',
  maxRetryAttempts: parseInt(process.env.MAX_RETRY_ATTEMPTS || '3', 10),
  retryBaseDelayMs: parseInt(process.env.RETRY_BASE_DELAY_MS || '5000', 10),
  workerPollIntervalMs: parseInt(process.env.WORKER_POLL_INTERVAL_MS || '2000', 10),
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = config;
