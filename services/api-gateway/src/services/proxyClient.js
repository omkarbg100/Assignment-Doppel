const config = require('../config/env');
const { AppError } = require('../utils/errors');

/**
 * Forwards an incoming Express request to a downstream microservice,
 * propagating correlation IDs and authenticated user headers.
 */
async function forwardRequest(baseUrl, targetPath, req, res, next) {
  try {
    const queryIndex = req.originalUrl.indexOf('?');
    const querySuffix = queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : '';
    const url = `${baseUrl}${targetPath}${querySuffix}`;

    const headers = {
      'content-type': 'application/json',
      'x-request-id': req.requestId || '',
    };

    if (req.user?.id) {
      headers['x-user-id'] = req.user.id;
      headers['x-user-email'] = req.user.email || '';
    }
    if (req.headers.authorization) {
      headers.authorization = req.headers.authorization;
    }

    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const response = await fetch(url, {
      method: req.method,
      headers,
      body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    return res.status(response.status).send(payload);
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      return next(new AppError(504, 'Downstream service timed out', 'GATEWAY_TIMEOUT'));
    }
    return next(
      new AppError(502, `Downstream service unavailable: ${err.message}`, 'BAD_GATEWAY')
    );
  }
}

module.exports = { forwardRequest };
