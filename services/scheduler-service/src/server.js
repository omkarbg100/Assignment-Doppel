const mongoose = require('mongoose');
const Redis = require('ioredis');
const { Kafka, Partitioners } = require('kafkajs');
const config = require('./config/env');
const logger = require('./utils/logger');
const { createApp } = require('./app');
const { runSchedulerCycle } = require('./services/schedulerJob');

async function start() {
  await mongoose.connect(config.mongoUri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 5000,
  });
  logger.info('Connected to MongoDB');

  const redisClient = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: true,
  });
  redisClient.on('error', (err) => logger.warn('Redis warning', { error: err.message }));
  await redisClient.connect();
  logger.info('Connected to Redis');

  const kafka = new Kafka({
    clientId: config.kafkaClientId,
    brokers: config.kafkaBrokers,
    retry: { initialRetryTime: 300, retries: 8 },
  });
  const producer = kafka.producer({ createPartitioner: Partitioners.DefaultPartitioner });
  let kafkaConnected = false;
  await producer.connect();
  kafkaConnected = true;
  logger.info('Connected Kafka producer');

  let lastRunStats = null;
  let polling = false;

  const executePoll = async () => {
    if (polling) return lastRunStats;
    polling = true;
    try {
      lastRunStats = {
        timestamp: new Date().toISOString(),
        ...(await runSchedulerCycle({ redisClient, producer })),
      };
      return lastRunStats;
    } catch (err) {
      logger.error('Scheduler cycle failed', { error: err.message });
      return lastRunStats;
    } finally {
      polling = false;
    }
  };

  const timer = setInterval(executePoll, config.pollIntervalMs);
  executePoll();

  const app = createApp({
    redisClient,
    getStats: () => lastRunStats,
    triggerPollNow: executePoll,
    isKafkaConnected: () => kafkaConnected,
  });

  const server = app.listen(config.port, () => {
    logger.info(`scheduler-service listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}, shutting down scheduler-service`);
    clearInterval(timer);
    server.close(async () => {
      await producer.disconnect();
      kafkaConnected = false;
      await redisClient.quit();
      await mongoose.disconnect();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) {
  start().catch((err) => {
    logger.error('Failed to start scheduler-service', { error: err.message });
    process.exit(1);
  });
}

module.exports = { start };
