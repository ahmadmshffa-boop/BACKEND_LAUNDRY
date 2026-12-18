const AppError = require('../utils/AppError');

/**
 * Middleware otorisasi berbasis role (RBAC).
 */
function requireRole(...allowedRoles) {
  return function roleGuard(req, _res, next) {
    if (!req.user) {
      return next(new AppError(401, 'Autentikasi diperlukan', 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(403, 'Anda tidak memiliki izin untuk mengakses fitur ini.', 'FORBIDDEN')
      );
    }

    return next();
  };
}

module.exports = {
  requireRole,
};
