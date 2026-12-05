const express = require('express');
const userController = require('../controllers/userController');

function createUserRouter() {
  const router = express.Router();

  router.post('/auth/register', userController.register);
  router.post('/auth/login', userController.login);

  router.get('/users/me', userController.getProfile);
  router.put('/users/me', userController.updateProfile);
  router.get('/internal/users/:id', userController.getUserById);

  return router;
}

module.exports = { createUserRouter };
