require('dotenv').config();

const config = {
  serviceName: 'scheduler-service',
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.SCHEDULER_SERVICE_PORT || process.env.PORT || '3003', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/reminder_system',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  kafkaBrokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
  kafkaClientId: `${process.env.KAFKA_CLIENT_ID || 'reminder-platform'}-scheduler`,
  topicNotificationJobs: process.env.KAFKA_TOPIC_NOTIFICATION_JOBS || 'notification-jobs',
  pollIntervalMs: parseInt(process.env.SCHEDULER_POLL_INTERVAL_MS || '15000', 10),
  lockTtlMs: parseInt(process.env.SCHEDULER_LOCK_TTL_MS || '10000', 10),
  batchSize: parseInt(process.env.SCHEDULER_BATCH_SIZE || '500', 10),
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = config;
