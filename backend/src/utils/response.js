/**
 * Mengirimkan response sukses dengan envelope standar API Teteth Laundry.
 */
function sendSuccess(res, { statusCode = 200, message = 'Berhasil', data = null, meta = null } = {}) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    meta,
  });
}

/**
 * Mengirimkan response error dengan envelope standar API Teteth Laundry.
 */
function sendError(res, { statusCode = 500, message = 'Terjadi kesalahan pada server', code = 'INTERNAL_ERROR', errors = null, extraMeta = null } = {}) {
  const meta = {
    code,
    ...(extraMeta && typeof extraMeta === 'object' ? extraMeta : {}),
  };

  if (Array.isArray(errors) && errors.length > 0) {
    meta.errors = errors;
  }

  return res.status(statusCode).json({
    success: false,
    message,
    data: null,
    meta,
  });
}

module.exports = {
  sendSuccess,
  sendError,
};
