const mongoose = require('mongoose');

const reminderSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    type: { type: String, enum: ['SALARY', 'BILL'], required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'USD' },
    category: { type: String, required: true },
    recipient: { type: String, required: true },
    dueDay: { type: Number, required: true },
    advanceNoticeDays: { type: Number, default: 1 },
    recurrence: { type: String, default: 'MONTHLY' },
    channels: { type: [String], default: ['email', 'push'] },
    nextDueDate: { type: Date, required: true },
    nextRunAt: { type: Date, required: true },
    lastNotifiedCycle: { type: String, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

reminderSchema.index({ isActive: 1, nextRunAt: 1 });

module.exports = mongoose.model('Reminder', reminderSchema);
