const Reminder = require('../models/Reminder');
const config = require('../config/env');
const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');
const { computeNextMonthlyRun, formatBillingCycle } = require('../utils/recurrence');
const {
  createReminderSchema,
  updateReminderSchema,
  listRemindersQuerySchema,
} = require('../validators/reminderValidators');
const {
  getCachedReminder,
  setCachedReminder,
  syncReminderScheduleIndex,
  removeReminderFromCache,
} = require('../services/redisCache');
const { publishEvent } = require('../services/kafkaProducer');

function requireUserId(req) {
  const userId = req.headers['x-user-id'];
  if (!userId) {
    throw new AppError(401, 'Missing authenticated user context', 'UNAUTHORIZED');
  }
  return userId;
}

async function createReminder(req, res, next) {
  try {
    const userId = requireUserId(req);
    const input = createReminderSchema.parse(req.body);
    const schedule = computeNextMonthlyRun(input.dueDay, input.advanceNoticeDays);

    const reminder = await Reminder.create({
      userId,
      ...input,
      recurrence: 'MONTHLY',
      nextDueDate: schedule.nextDueDate,
      nextRunAt: schedule.nextRunAt,
    });

    await setCachedReminder(reminder.toObject());
    await syncReminderScheduleIndex(reminder);
    await publishEvent(
      config.topicReminderEvents,
      userId,
      'reminder.created',
      reminder.toObject()
    );

    logger.info('Reminder created', { reminderId: reminder._id.toString(), userId });
    res.status(201).json({ success: true, data: reminder });
  } catch (err) {
    next(err);
  }
}

async function listReminders(req, res, next) {
  try {
    const userId = requireUserId(req);
    const query = listRemindersQuerySchema.parse(req.query);

    const filter = { userId };
    if (query.type) filter.type = query.type;
    if (query.category) filter.category = query.category;
    if (query.isActive !== undefined) filter.isActive = query.isActive;

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      Reminder.find(filter)
        .sort({ nextDueDate: 1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      Reminder.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getReminderById(req, res, next) {
  try {
    const userId = requireUserId(req);
    const { id } = req.params;

    const cached = await getCachedReminder(id);
    if (cached && cached.userId === userId) {
      return res.json({ success: true, data: cached, cached: true });
    }

    const reminder = await Reminder.findOne({ _id: id, userId }).lean();
    if (!reminder) {
      throw new AppError(404, 'Reminder not found', 'REMINDER_NOT_FOUND');
    }

    await setCachedReminder(reminder);
    return res.json({ success: true, data: reminder, cached: false });
  } catch (err) {
    return next(err);
  }
}

async function updateReminder(req, res, next) {
  try {
    const userId = requireUserId(req);
    const { id } = req.params;
    const input = updateReminderSchema.parse(req.body);

    const reminder = await Reminder.findOne({ _id: id, userId });
    if (!reminder) {
      throw new AppError(404, 'Reminder not found', 'REMINDER_NOT_FOUND');
    }

    const scheduleChanged =
      input.dueDay !== undefined || input.advanceNoticeDays !== undefined;

    Object.assign(reminder, input);
    if (scheduleChanged) {
      const schedule = computeNextMonthlyRun(
        reminder.dueDay,
        reminder.advanceNoticeDays
      );
      reminder.nextDueDate = schedule.nextDueDate;
      reminder.nextRunAt = schedule.nextRunAt;
    }

    await reminder.save();
    await setCachedReminder(reminder.toObject());
    await syncReminderScheduleIndex(reminder);
    await publishEvent(
      config.topicReminderEvents,
      userId,
      'reminder.updated',
      reminder.toObject()
    );

    logger.info('Reminder updated', { reminderId: id, userId });
    return res.json({ success: true, data: reminder });
  } catch (err) {
    return next(err);
  }
}

async function deleteReminder(req, res, next) {
  try {
    const userId = requireUserId(req);
    const { id } = req.params;

    const deleted = await Reminder.findOneAndDelete({ _id: id, userId }).lean();
    if (!deleted) {
      throw new AppError(404, 'Reminder not found', 'REMINDER_NOT_FOUND');
    }

    await removeReminderFromCache(id);
    await publishEvent(config.topicReminderEvents, userId, 'reminder.deleted', {
      reminderId: id,
      userId,
    });

    logger.info('Reminder deleted', { reminderId: id, userId });
    return res.json({ success: true, message: 'Reminder deleted successfully' });
  } catch (err) {
    return next(err);
  }
}

/**
 * Allows manual triggering of a reminder notification job for testing or on-demand alerts.
 */
async function triggerReminderNow(req, res, next) {
  try {
    const userId = requireUserId(req);
    const { id } = req.params;

    const reminder = await Reminder.findOne({ _id: id, userId }).lean();
    if (!reminder) {
      throw new AppError(404, 'Reminder not found', 'REMINDER_NOT_FOUND');
    }

    const cycle = formatBillingCycle(reminder.nextDueDate);
    const idempotencyKey = `notif:${id}:${cycle}:manual-${Date.now()}`;

    await publishEvent(config.topicNotificationJobs, userId, 'notification.dispatch', {
      idempotencyKey,
      reminderId: id,
      userId,
      title: reminder.title,
      type: reminder.type,
      amount: reminder.amount,
      currency: reminder.currency,
      category: reminder.category,
      recipient: reminder.recipient,
      dueDate: reminder.nextDueDate,
      billingCycle: cycle,
      channels: reminder.channels,
      attempt: 1,
    });

    logger.info('Manual reminder notification dispatched', {
      reminderId: id,
      userId,
      idempotencyKey,
    });

    return res.status(202).json({
      success: true,
      message: 'Notification job enqueued',
      data: { idempotencyKey, reminderId: id },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createReminder,
  listReminders,
  getReminderById,
  updateReminder,
  deleteReminder,
  triggerReminderNow,
};
