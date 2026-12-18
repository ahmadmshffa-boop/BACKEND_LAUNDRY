/**
 * Error operasional terstruktur untuk lapisan service, middleware, dan controller.
 */
class AppError extends Error {
  constructor(statusCode, message, code = 'APP_ERROR', errors = null, extraMeta = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    this.extraMeta = extraMeta;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
