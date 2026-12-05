const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { AppError } = require('../utils/errors');

function requireAuth(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError(401, 'Missing Bearer authorization token', 'UNAUTHORIZED'));
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    req.user = {
      id: decoded.sub,
      email: decoded.email,
    };
    return next();
  } catch (_err) {
    return next(new AppError(401, 'Invalid or expired JWT token', 'INVALID_TOKEN'));
  }
}

module.exports = { requireAuth };
