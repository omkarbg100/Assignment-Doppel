const RETRY_QUEUE_KEY = 'retry:delayed_queue';

// Atomic pop of due retry jobs from Redis Sorted Set so scaled workers don't duplicate
const POP_DUE_RETRIES_LUA = `
local items = redis.call("ZRANGEBYSCORE", KEYS[1], "-inf", ARGV[1], "LIMIT", 0, tonumber(ARGV[2]))
if #items > 0 then
  redis.call("ZREM", KEYS[1], unpack(items))
end
return items
`;

/**
 * Exponential backoff delay with a 5-minute cap.
 * attempt=2 -> baseDelayMs, attempt=3 -> 2*baseDelayMs, attempt=4 -> 4*baseDelayMs
 */
function computeBackoffMs(attempt, baseDelayMs = 5000) {
  const exponent = Math.max(0, attempt - 2);
  return Math.min(baseDelayMs * Math.pow(2, exponent), 300000);
}

async function enqueueDelayedRetry(redisClient, jobPayload, executeAtMs) {
  await redisClient.zadd(RETRY_QUEUE_KEY, executeAtMs, JSON.stringify(jobPayload));
}

async function popReadyRetries(redisClient, nowMs = Date.now(), limit = 50) {
  const rawItems = await redisClient.eval(
    POP_DUE_RETRIES_LUA,
    1,
    RETRY_QUEUE_KEY,
    String(nowMs),
    String(limit)
  );
  return (rawItems || []).map((item) => JSON.parse(item));
}

module.exports = {
  RETRY_QUEUE_KEY,
  computeBackoffMs,
  enqueueDelayedRetry,
  popReadyRetries,
};
