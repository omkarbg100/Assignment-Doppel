require('dotenv').config();

const config = {
  serviceName: 'notification-service',
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.NOTIFICATION_SERVICE_PORT || process.env.PORT || '3004', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/reminder_system',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  idempotencyTtlSeconds: parseInt(process.env.REDIS_IDEMPOTENCY_TTL_SECONDS || '86400', 10),
  userServiceUrl: process.env.USER_SERVICE_URL || 'http://localhost:3001',
  kafkaBrokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
  kafkaClientId: `${process.env.KAFKA_CLIENT_ID || 'reminder-platform'}-notification`,
  kafkaGroupId: 'notification-service-group',
  topicNotificationJobs: process.env.KAFKA_TOPIC_NOTIFICATION_JOBS || 'notification-jobs',
  topicNotificationRetry: process.env.KAFKA_TOPIC_NOTIFICATION_RETRY || 'notification-retry',
  topicNotificationSent: process.env.KAFKA_TOPIC_NOTIFICATION_SENT || 'notification-sent',
  simulateFailureRate: parseFloat(process.env.SIMULATE_FAILURE_RATE || '0'),
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = config;
