const mongoose = require('mongoose');

const reminderSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    type: {
      type: String,
      enum: ['SALARY', 'BILL'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    currency: {
      type: String,
      default: 'USD',
      uppercase: true,
      trim: true,
      maxlength: 3,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    recipient: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    dueDay: {
      type: Number,
      required: true,
      min: 1,
      max: 31,
    },
    advanceNoticeDays: {
      type: Number,
      default: 1,
      min: 0,
      max: 15,
    },
    recurrence: {
      type: String,
      enum: ['MONTHLY'],
      default: 'MONTHLY',
    },
    channels: {
      type: [String],
      enum: ['email', 'push', 'sms'],
      default: ['email', 'push'],
    },
    nextDueDate: {
      type: Date,
      required: true,
    },
    nextRunAt: {
      type: Date,
      required: true,
    },
    lastNotifiedCycle: {
      type: String,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Supports 1M+ users: scheduler scans active due jobs without full collection scan
reminderSchema.index({ isActive: 1, nextRunAt: 1 });
// Fast paginated user dashboard queries
reminderSchema.index({ userId: 1, isActive: 1, nextDueDate: 1 });
reminderSchema.index({ userId: 1, type: 1, category: 1 });

module.exports = mongoose.model('Reminder', reminderSchema);
