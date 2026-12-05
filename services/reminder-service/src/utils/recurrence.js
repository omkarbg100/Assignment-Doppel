/**
 * Returns the number of days in a given UTC year and 0-indexed month.
 */
function daysInMonthUTC(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Builds a UTC Date for a specific year, 0-indexed month, and desired day-of-month,
 * clamping to the last day of that month (e.g. day 31 in February becomes 28 or 29).
 */
function buildClampedMonthlyDate(year, monthIndex, dueDay, hourUTC = 9) {
  const maxDay = daysInMonthUTC(year, monthIndex);
  const clampedDay = Math.min(Math.max(dueDay, 1), maxDay);
  return new Date(Date.UTC(year, monthIndex, clampedDay, hourUTC, 0, 0, 0));
}

/**
 * Computes the next monthly due date and trigger run date (`dueDate - advanceNoticeDays`).
 * If the trigger date for the reference month is already in the past, advances to next month.
 */
function computeNextMonthlyRun(dueDay, advanceNoticeDays = 0, referenceDate = new Date()) {
  const ref = new Date(referenceDate);
  let year = ref.getUTCFullYear();
  let month = ref.getUTCMonth();

  let dueDate = buildClampedMonthlyDate(year, month, dueDay);
  let runDate = new Date(dueDate.getTime() - advanceNoticeDays * 86400000);

  if (runDate <= ref) {
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
    dueDate = buildClampedMonthlyDate(year, month, dueDay);
    runDate = new Date(dueDate.getTime() - advanceNoticeDays * 86400000);
  }

  return {
    nextDueDate: dueDate,
    nextRunAt: runDate,
    billingCycle: formatBillingCycle(dueDate),
  };
}

/**
 * Formats a Date into `YYYY-MM` representing the monthly billing/salary cycle.
 */
function formatBillingCycle(date) {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

module.exports = {
  daysInMonthUTC,
  buildClampedMonthlyDate,
  computeNextMonthlyRun,
  formatBillingCycle,
};
