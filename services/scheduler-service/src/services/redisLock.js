const crypto = require('crypto');

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

/**
 * Acquires a Redis distributed lock using SET NX PX so only one scheduler replica
 * scans a polling window at a time.
 */
async function acquireLock(redisClient, lockKey, ttlMs) {
  const token = crypto.randomUUID();
  const result = await redisClient.set(lockKey, token, 'PX', ttlMs, 'NX');
  return result === 'OK' ? token : null;
}

async function releaseLock(redisClient, lockKey, token) {
  if (!token) return 0;
  return redisClient.eval(RELEASE_LOCK_LUA, 1, lockKey, token);
}

/**
 * Atomically marks a reminder+cycle pair as scheduled in Redis for 35 days
 * to prevent duplicate dispatch across replicas or restarts.
 */
async function claimCycleSlot(redisClient, reminderId, billingCycle) {
  const key = `scheduled:${reminderId}:${billingCycle}`;
  const res = await redisClient.set(key, '1', 'EX', 35 * 86400, 'NX');
  return res === 'OK';
}

module.exports = {
  acquireLock,
  releaseLock,
  claimCycleSlot,
};
