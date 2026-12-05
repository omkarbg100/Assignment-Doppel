const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { sendSimulatedNotification } = require('../src/services/deliverySimulator');

describe('notification-service delivery simulator', () => {
  it('delivers enabled channels based on user preferences', async () => {
    const result = await sendSimulatedNotification(
      {
        idempotencyKey: 'notif:r1:2026-04',
        userId: 'u1',
        reminderId: 'r1',
        type: 'BILL',
        amount: 120,
        currency: 'USD',
        recipient: 'Electric Utility',
        channels: ['email', 'push', 'sms'],
      },
      {
        email: 'alice@example.com',
        notificationPreferences: { email: true, push: false, sms: false },
      },
      0
    );

    assert.deepEqual(result.deliveredChannels, ['email']);
  });

  it('throws on deterministic fail@ recipient to trigger retry pipeline', async () => {
    await assert.rejects(
      () =>
        sendSimulatedNotification(
          {
            idempotencyKey: 'notif:r2:2026-04',
            userId: 'u1',
            reminderId: 'r2',
            type: 'BILL',
            amount: 50,
            currency: 'USD',
            recipient: 'fail@vendor.test',
            channels: ['email'],
          },
          null,
          0
        ),
      /Simulated downstream notification provider failure/
    );
  });
});
