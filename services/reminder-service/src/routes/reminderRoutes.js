const express = require('express');
const controller = require('../controllers/reminderController');

function createReminderRouter() {
  const router = express.Router();

  router.post('/reminders', controller.createReminder);
  router.get('/reminders', controller.listReminders);
  router.get('/reminders/:id', controller.getReminderById);
  router.put('/reminders/:id', controller.updateReminder);
  router.delete('/reminders/:id', controller.deleteReminder);
  router.post('/reminders/:id/trigger', controller.triggerReminderNow);

  return router;
}

module.exports = { createReminderRouter };
