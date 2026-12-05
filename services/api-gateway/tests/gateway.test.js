const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimiter } = require('../src/middleware/rateLimiter');

describe('api-gateway rateLimiter', () => {
  it('blocks requests exceeding configured threshold in Redis window', async () => {
    const counts = new Map();
    const mockRedis = {
      status: 'ready',
      async incr(key) {
        const next = (counts.get(key) || 0) + 1;
        counts.set(key, next);
        return next;
      },
      async expire() {
        return 1;
      },
    };

    const limiter = createRateLimiter(mockRedis);
    const headers = {};
    const res = {
      setHeader(k, v) {
        headers[k] = v;
      },
    };

    let lastErr = null;
    for (let i = 0; i < 101; i += 1) {
      lastErr = null;
      await limiter({ ip: '127.0.0.1' }, res, (err) => {
        lastErr = err || null;
      });
    }

    assert.ok(lastErr);
    assert.equal(lastErr.statusCode, 429);
    assert.equal(lastErr.code, 'RATE_LIMIT_EXCEEDED');
  });
});
