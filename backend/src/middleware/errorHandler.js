const AppError = require('../utils/AppError');
const { sendError } = require('../utils/response');
const { getEnv } = require('../config/env');

/**
 * Handler untuk route yang tidak terdaftar (404).
 */
function notFoundHandler(req, res) {
  return sendError(res, {
    statusCode: 404,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`,
    code: 'ROUTE_NOT_FOUND',
  });
}

/**
 * Global error handler Express untuk menerjemahkan AppError, error SQL, dan error tak terduga.
 */
function errorHandler(err, req, res, _next) {
  const { nodeEnv } = getEnv();

  if (err instanceof AppError) {
    return sendError(res, {
      statusCode: err.statusCode,
      message: err.message,
      code: err.code,
      errors: err.errors,
      extraMeta: err.extraMeta,
    });
  }

  // Error parsing JSON body dari express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, {
      statusCode: 400,
      message: 'Format JSON pada request body tidak valid',
      code: 'INVALID_JSON',
    });
  }

  // Error duplikat constraint unik MySQL
  if (err && err.code === 'ER_DUP_ENTRY') {
    return sendError(res, {
      statusCode: 409,
      message: 'Data sudah terdaftar dan melanggar aturan keunikan',
      code: 'DUPLICATE_ENTRY',
    });
  }

  if (nodeEnv !== 'production' && nodeEnv !== 'test') {
    console.error('[UnhandledError]', err);
  }

  return sendError(res, {
    statusCode: 500,
    message: 'Terjadi kesalahan internal pada server',
    code: 'INTERNAL_ERROR',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
