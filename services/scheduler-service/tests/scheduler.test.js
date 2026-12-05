const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { acquireLock, releaseLock, claimCycleSlot } = require('../src/services/redisLock');
const { buildIdempotencyKey } = require('../src/services/schedulerJob');
const { advanceToNextMonth, formatBillingCycle } = require('../src/utils/recurrence');

describe('scheduler-service distributed lock and idempotency', () => {
  it('acquires and releases Redis lock safely by token', async () => {
    const store = new Map();
    const mockRedis = {
      async set(key, val, _px, _ttl, nx) {
        if (nx === 'NX' && store.has(key)) return null;
        store.set(key, val);
        return 'OK';
      },
      async eval(_script, _numKeys, key, token) {
        if (store.get(key) === token) {
          store.delete(key);
          return 1;
        }
        return 0;
      },
    };

    const token1 = await acquireLock(mockRedis, 'lock:scheduler:poll', 5000);
    assert.ok(token1);

    const token2 = await acquireLock(mockRedis, 'lock:scheduler:poll', 5000);
    assert.equal(token2, null);

    assert.equal(await releaseLock(mockRedis, 'lock:scheduler:poll', 'wrong-token'), 0);
    assert.equal(await releaseLock(mockRedis, 'lock:scheduler:poll', token1), 1);
  });

  it('prevents duplicate cycle claims and advances due date cleanly', async () => {
    const seen = new Set();
    const mockRedis = {
      async set(key, _val, _ex, _ttl, nx) {
        if (nx === 'NX' && seen.has(key)) return null;
        seen.add(key);
        return 'OK';
      },
    };

    assert.equal(await claimCycleSlot(mockRedis, 'rem-1', '2026-04'), true);
    assert.equal(await claimCycleSlot(mockRedis, 'rem-1', '2026-04'), false);
    assert.equal(buildIdempotencyKey('rem-1', '2026-04'), 'notif:rem-1:2026-04');

    const { nextDueDate } = advanceToNextMonth(31, 1, new Date('2026-01-31T09:00:00.000Z'));
    assert.equal(formatBillingCycle(nextDueDate), '2026-02');
    assert.equal(nextDueDate.toISOString(), '2026-02-28T09:00:00.000Z');
  });
});
