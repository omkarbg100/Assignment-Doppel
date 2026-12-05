const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { computeBackoffMs, enqueueDelayedRetry, popReadyRetries } = require('../src/services/retryQueue');

describe('worker-service exponential backoff and retry queue', () => {
  it('computes exponential backoff with cap', () => {
    assert.equal(computeBackoffMs(2, 5000), 5000);
    assert.equal(computeBackoffMs(3, 5000), 10000);
    assert.equal(computeBackoffMs(4, 5000), 20000);
    assert.equal(computeBackoffMs(20, 5000), 300000);
  });

  it('enqueues and atomically pops only ready retries', async () => {
    const zset = new Map();
    const mockRedis = {
      async zadd(_key, score, member) {
        zset.set(member, score);
      },
      async eval(_script, _numKeys, _key, maxScoreStr, limitStr) {
        const maxScore = Number(maxScoreStr);
        const limit = Number(limitStr);
        const due = [];
        for (const [member, score] of zset.entries()) {
          if (score <= maxScore && due.length < limit) {
            due.push(member);
          }
        }
        for (const member of due) zset.delete(member);
        return due;
      },
    };

    const now = 100000;
    await enqueueDelayedRetry(mockRedis, { idempotencyKey: 'job-due' }, now - 500);
    await enqueueDelayedRetry(mockRedis, { idempotencyKey: 'job-future' }, now + 5000);

    const popped = await popReadyRetries(mockRedis, now, 10);
    assert.equal(popped.length, 1);
    assert.equal(popped[0].idempotencyKey, 'job-due');
    assert.equal(zset.size, 1);
  });
});
