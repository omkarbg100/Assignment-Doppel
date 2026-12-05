require('dotenv').config();

const config = {
  serviceName: 'reminder-service',
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.REMINDER_SERVICE_PORT || process.env.PORT || '3002', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/reminder_system',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  reminderTtlSeconds: parseInt(process.env.REDIS_REMINDER_TTL_SECONDS || '120', 10),
  kafkaBrokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
  kafkaClientId: `${process.env.KAFKA_CLIENT_ID || 'reminder-platform'}-reminder`,
  topicReminderEvents: process.env.KAFKA_TOPIC_REMINDER_EVENTS || 'reminder-events',
  topicNotificationJobs: process.env.KAFKA_TOPIC_NOTIFICATION_JOBS || 'notification-jobs',
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = config;
