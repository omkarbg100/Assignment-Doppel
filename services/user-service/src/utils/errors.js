const logger = require('./logger');

/**
 * Operational application error with HTTP status code and optional details.
 */
class AppError extends Error {
  constructor(statusCode, message, code = 'INTERNAL_ERROR', details = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
}

function errorHandler(err, req, res, _next) {
  if (err.name === 'ZodError') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: err.errors.map((e) => ({
          field: e.path.join('.'),
          message: e.message,
        })),
      },
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      error: {
        code: 'DUPLICATE_KEY',
        message: 'A resource with the given unique value already exists',
      },
    });
  }

  const statusCode = err.isOperational ? err.statusCode : 500;
  if (statusCode >= 500) {
    logger.error('Unhandled error in user-service', {
      requestId: req.headers['x-request-id'],
      error: err.message,
      stack: err.stack,
    });
  }

  return res.status(statusCode).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: err.isOperational ? err.message : 'Internal server error',
      ...(err.details ? { details: err.details } : {}),
    },
  });
}

module.exports = { AppError, notFoundHandler, errorHandler };
