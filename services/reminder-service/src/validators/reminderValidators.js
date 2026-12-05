const { z } = require('zod');

const createReminderSchema = z.object({
  title: z.string().trim().min(2).max(120),
  type: z.enum(['SALARY', 'BILL']),
  amount: z.number().positive(),
  currency: z.string().trim().length(3).toUpperCase().optional().default('USD'),
  category: z.string().trim().min(2).max(60),
  recipient: z.string().trim().min(2).max(140),
  dueDay: z.number().int().min(1).max(31),
  advanceNoticeDays: z.number().int().min(0).max(15).optional().default(1),
  channels: z
    .array(z.enum(['email', 'push', 'sms']))
    .min(1)
    .optional()
    .default(['email', 'push']),
  notes: z.string().trim().max(500).optional().default(''),
});

const updateReminderSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    type: z.enum(['SALARY', 'BILL']).optional(),
    amount: z.number().positive().optional(),
    currency: z.string().trim().length(3).toUpperCase().optional(),
    category: z.string().trim().min(2).max(60).optional(),
    recipient: z.string().trim().min(2).max(140).optional(),
    dueDay: z.number().int().min(1).max(31).optional(),
    advanceNoticeDays: z.number().int().min(0).max(15).optional(),
    channels: z.array(z.enum(['email', 'push', 'sms'])).min(1).optional(),
    isActive: z.boolean().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const listRemindersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  type: z.enum(['SALARY', 'BILL']).optional(),
  category: z.string().trim().optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

module.exports = {
  createReminderSchema,
  updateReminderSchema,
  listRemindersQuerySchema,
};
