const mongoose = require('mongoose');

const notificationLogSchema = new mongoose.Schema(
  {
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    reminderId: {
      type: String,
      required: true,
      index: true,
    },
    userId: {
      type: String,
      required: true,
    },
    title: { type: String, required: true },
    type: { type: String, enum: ['SALARY', 'BILL'], required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'USD' },
    recipient: { type: String, required: true },
    billingCycle: { type: String, required: true },
    channels: { type: [String], default: ['email', 'push'] },
    status: {
      type: String,
      enum: ['PROCESSING', 'SENT', 'RETRYING', 'FAILED_DLQ'],
      default: 'PROCESSING',
    },
    attempts: { type: Number, default: 1 },
    lastError: { type: String, default: null },
    sentAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

notificationLogSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('NotificationLog', notificationLogSchema);
