const AppError = require('../utils/AppError');

/**
 * Rate limiter in-memory sederhana untuk endpoint sensitif seperti login.
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, maxAttempts = 20 } = {}) {
  const attempts = new Map();

  return function rateLimitMiddleware(req, _res, next) {
    if (process.env.NODE_ENV === 'test' && process.env.ENABLE_RATE_LIMIT_TEST !== 'true') {
      return next();
    }

    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const record = attempts.get(key);

    if (!record || now > record.resetAt) {
      attempts.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (record.count >= maxAttempts) {
      return next(
        new AppError(
          429,
          'Terlalu banyak percobaan login. Silakan coba lagi beberapa saat lagi.',
          'RATE_LIMIT_EXCEEDED'
        )
      );
    }

    record.count += 1;
    return next();
  };
}

module.exports = {
  createRateLimiter,
};
