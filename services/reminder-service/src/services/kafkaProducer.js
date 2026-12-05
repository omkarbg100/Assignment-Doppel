const { Kafka, Partitioners } = require('kafkajs');
const config = require('../config/env');
const logger = require('../utils/logger');

let producer = null;
let connected = false;

async function initKafkaProducer() {
  if (producer) return producer;
  const kafka = new Kafka({
    clientId: config.kafkaClientId,
    brokers: config.kafkaBrokers,
    retry: {
      initialRetryTime: 300,
      retries: 8,
    },
  });

  producer = kafka.producer({
    createPartitioner: Partitioners.DefaultPartitioner,
  });

  await producer.connect();
  connected = true;
  logger.info('Connected Kafka producer', { brokers: config.kafkaBrokers });
  return producer;
}

function isKafkaConnected() {
  return connected;
}

async function publishEvent(topic, key, eventType, payload) {
  if (!producer || !connected) {
    logger.warn('Kafka producer not connected, skipping publish', { topic, eventType });
    return;
  }

  await producer.send({
    topic,
    messages: [
      {
        key: String(key),
        value: JSON.stringify({
          eventType,
          timestamp: new Date().toISOString(),
          payload,
        }),
      },
    ],
  });
}

async function disconnectKafkaProducer() {
  if (producer && connected) {
    await producer.disconnect();
    connected = false;
  }
}

module.exports = {
  initKafkaProducer,
  isKafkaConnected,
  publishEvent,
  disconnectKafkaProducer,
};
