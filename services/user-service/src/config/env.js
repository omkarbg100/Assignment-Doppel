require('dotenv').config();

const config = {
  serviceName: 'user-service',
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.USER_SERVICE_PORT || process.env.PORT || '3001', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/reminder_system',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  profileTtlSeconds: parseInt(process.env.REDIS_PROFILE_TTL_SECONDS || '300', 10),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  bcryptSaltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10),
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = config;
