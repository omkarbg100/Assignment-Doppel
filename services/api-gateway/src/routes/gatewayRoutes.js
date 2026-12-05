const express = require('express');
const config = require('../config/env');
const { requireAuth } = require('../middleware/authMiddleware');
const {
  validateBody,
  registerBodySchema,
  loginBodySchema,
  createReminderBodySchema,
} = require('../middleware/validateRequest');
const { forwardRequest } = require('../services/proxyClient');

function createGatewayRouter() {
  const router = express.Router();

  // Public auth endpoints -> user-service
  router.post('/auth/register', validateBody(registerBodySchema), (req, res, next) =>
    forwardRequest(config.services.user, '/auth/register', req, res, next)
  );
  router.post('/auth/login', validateBody(loginBodySchema), (req, res, next) =>
    forwardRequest(config.services.user, '/auth/login', req, res, next)
  );

  // Protected user profile endpoints -> user-service
  router.get('/users/me', requireAuth, (req, res, next) =>
    forwardRequest(config.services.user, '/users/me', req, res, next)
  );
  router.put('/users/me', requireAuth, (req, res, next) =>
    forwardRequest(config.services.user, '/users/me', req, res, next)
  );

  // Protected reminder CRUD endpoints -> reminder-service
  router.post(
    '/reminders',
    requireAuth,
    validateBody(createReminderBodySchema),
    (req, res, next) =>
      forwardRequest(config.services.reminder, '/reminders', req, res, next)
  );
  router.get('/reminders', requireAuth, (req, res, next) =>
    forwardRequest(config.services.reminder, '/reminders', req, res, next)
  );
  router.get('/reminders/:id', requireAuth, (req, res, next) =>
    forwardRequest(config.services.reminder, `/reminders/${req.params.id}`, req, res, next)
  );
  router.put('/reminders/:id', requireAuth, (req, res, next) =>
    forwardRequest(config.services.reminder, `/reminders/${req.params.id}`, req, res, next)
  );
  router.delete('/reminders/:id', requireAuth, (req, res, next) =>
    forwardRequest(config.services.reminder, `/reminders/${req.params.id}`, req, res, next)
  );
  router.post('/reminders/:id/trigger', requireAuth, (req, res, next) =>
    forwardRequest(
      config.services.reminder,
      `/reminders/${req.params.id}/trigger`,
      req,
      res,
      next
    )
  );

  // Protected notification history endpoint -> notification-service
  router.get('/notifications', requireAuth, (req, res, next) =>
    forwardRequest(config.services.notification, '/notifications', req, res, next)
  );

  return router;
}

module.exports = { createGatewayRouter };
