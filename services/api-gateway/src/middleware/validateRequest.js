const { z } = require('zod');

function validateBody(schema) {
  return (req, _res, next) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      next(err);
    }
  };
}

const registerBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  phone: z.string().trim().min(7).max(20).optional().nullable(),
  timezone: z.string().trim().min(1).max(64).optional(),
  notificationPreferences: z
    .object({
      email: z.boolean().optional(),
      push: z.boolean().optional(),
      sms: z.boolean().optional(),
    })
    .optional(),
});

const loginBodySchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const createReminderBodySchema = z.object({
  title: z.string().trim().min(2).max(120),
  type: z.enum(['SALARY', 'BILL']),
  amount: z.number().positive(),
  currency: z.string().trim().length(3).optional(),
  category: z.string().trim().min(2).max(60),
  recipient: z.string().trim().min(2).max(140),
  dueDay: z.number().int().min(1).max(31),
  advanceNoticeDays: z.number().int().min(0).max(15).optional(),
  channels: z.array(z.enum(['email', 'push', 'sms'])).min(1).optional(),
  notes: z.string().trim().max(500).optional(),
});

module.exports = {
  validateBody,
  registerBodySchema,
  loginBodySchema,
  createReminderBodySchema,
};
