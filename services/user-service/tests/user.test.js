const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  registerSchema,
  loginSchema,
  updateProfileSchema,
} = require('../src/validators/userValidators');
const {
  profileCacheKey,
  getCachedProfile,
  setCachedProfile,
  invalidateCachedProfile,
} = require('../src/services/redisClient');

describe('user-service validators', () => {
  it('validates a complete registration payload and normalizes email', () => {
    const parsed = registerSchema.parse({
      name: '  Alice Johnson ',
      email: 'ALICE@Example.com ',
      password: 'strongPassword123',
      timezone: 'America/New_York',
    });

    assert.equal(parsed.name, 'Alice Johnson');
    assert.equal(parsed.email, 'alice@example.com');
    assert.equal(parsed.timezone, 'America/New_York');
  });

  it('rejects short password on registration', () => {
    assert.throws(
      () =>
        registerSchema.parse({
          name: 'Bob',
          email: 'bob@example.com',
          password: '123',
        }),
      /String must contain at least 8 character/
    );
  });

  it('requires at least one field on profile update', () => {
    assert.throws(() => updateProfileSchema.parse({}), /At least one field/);
  });

  it('validates login credentials shape', () => {
    const parsed = loginSchema.parse({ email: 'USER@test.com', password: 'secret' });
    assert.equal(parsed.email, 'user@test.com');
  });
});

describe('user-service Redis profile cache helpers', () => {
  it('stores, reads, and invalidates user profile in Redis', async () => {
    const store = new Map();
    const mockRedis = {
      status: 'ready',
      async get(key) {
        return store.get(key) ?? null;
      },
      async set(key, value) {
        store.set(key, value);
      },
      async del(key) {
        store.delete(key);
      },
    };

    const profile = { id: 'user-123', name: 'Alice', email: 'alice@example.com' };
    await setCachedProfile(profile, mockRedis);
    assert.equal(store.has(profileCacheKey('user-123')), true);

    const cached = await getCachedProfile('user-123', mockRedis);
    assert.deepEqual(cached, profile);

    await invalidateCachedProfile('user-123', mockRedis);
    const afterDelete = await getCachedProfile('user-123', mockRedis);
    assert.equal(afterDelete, null);
  });
});
