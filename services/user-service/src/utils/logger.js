const config = require('../config/env');

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const currentLevel = LEVELS[config.logLevel] ?? LEVELS.info;

function writeLog(level, message, meta = {}) {
  if (LEVELS[level] > currentLevel) return;
  const entry = {
    timestamp: new Date().toISOString(),
    service: config.serviceName,
    level,
    message,
    ...meta,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else {
    console.log(line);
  }
}

module.exports = {
  error: (msg, meta) => writeLog('error', msg, meta),
  warn: (msg, meta) => writeLog('warn', msg, meta),
  info: (msg, meta) => writeLog('info', msg, meta),
  debug: (msg, meta) => writeLog('debug', msg, meta),
};
