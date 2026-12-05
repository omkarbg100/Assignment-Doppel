const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  daysInMonthUTC,
  buildClampedMonthlyDate,
  computeNextMonthlyRun,
  formatBillingCycle,
} = require('../src/utils/recurrence');

describe('reminder-service monthly recurrence', () => {
  it('clamps day 31 to Feb 28 on non-leap years and Feb 29 on leap years', () => {
    assert.equal(daysInMonthUTC(2025, 1), 28);
    assert.equal(daysInMonthUTC(2024, 1), 29);

    const feb2025 = buildClampedMonthlyDate(2025, 1, 31);
    assert.equal(feb2025.toISOString(), '2025-02-28T09:00:00.000Z');

    const feb2024 = buildClampedMonthlyDate(2024, 1, 31);
    assert.equal(feb2024.toISOString(), '2024-02-29T09:00:00.000Z');
  });

  it('computes next run date factoring advanceNoticeDays', () => {
    const ref = new Date('2026-03-05T10:00:00.000Z');
    const result = computeNextMonthlyRun(15, 2, ref);

    assert.equal(result.nextDueDate.toISOString(), '2026-03-15T09:00:00.000Z');
    assert.equal(result.nextRunAt.toISOString(), '2026-03-13T09:00:00.000Z');
    assert.equal(result.billingCycle, '2026-03');
  });

  it('rolls over to next month when current month run window has passed', () => {
    const ref = new Date('2026-03-14T10:00:00.000Z');
    const result = computeNextMonthlyRun(15, 2, ref);

    assert.equal(result.nextDueDate.toISOString(), '2026-04-15T09:00:00.000Z');
    assert.equal(result.nextRunAt.toISOString(), '2026-04-13T09:00:00.000Z');
    assert.equal(result.billingCycle, '2026-04');
  });

  it('formats billing cycle as YYYY-MM', () => {
    assert.equal(formatBillingCycle(new Date('2026-12-01T00:00:00.000Z')), '2026-12');
  });
});
