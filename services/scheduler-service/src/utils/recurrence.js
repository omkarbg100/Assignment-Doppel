function daysInMonthUTC(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function buildClampedMonthlyDate(year, monthIndex, dueDay, hourUTC = 9) {
  const maxDay = daysInMonthUTC(year, monthIndex);
  const clampedDay = Math.min(Math.max(dueDay, 1), maxDay);
  return new Date(Date.UTC(year, monthIndex, clampedDay, hourUTC, 0, 0, 0));
}

/**
 * Advances a reminder's due date by one calendar month after the current cycle fires.
 */
function advanceToNextMonth(dueDay, advanceNoticeDays = 0, currentDueDate = new Date()) {
  const base = new Date(currentDueDate);
  let year = base.getUTCFullYear();
  let month = base.getUTCMonth() + 1;
  if (month > 11) {
    month = 0;
    year += 1;
  }

  const nextDueDate = buildClampedMonthlyDate(year, month, dueDay);
  const nextRunAt = new Date(nextDueDate.getTime() - advanceNoticeDays * 86400000);
  return { nextDueDate, nextRunAt };
}

function formatBillingCycle(date) {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

module.exports = {
  advanceToNextMonth,
  formatBillingCycle,
};
