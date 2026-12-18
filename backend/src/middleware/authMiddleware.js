const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');
const { getEnv } = require('../config/env');
const userRepository = require('../repositories/userRepository');

/**
 * Memverifikasi JWT Bearer token dan memastikan akun masih ada serta berstatus ACTIVE di MySQL.
 */
async function authMiddleware(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Token autentikasi tidak ditemukan', 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'Token autentikasi tidak valid', 'UNAUTHORIZED');
    }

    const { jwt: jwtConfig } = getEnv();
    if (!jwtConfig.secret) {
      throw new AppError(500, 'Konfigurasi JWT_SECRET belum tersedia', 'SERVER_CONFIG_ERROR');
    }

    let payload;
    try {
      payload = jwt.verify(token, jwtConfig.secret);
    } catch (jwtError) {
      const code = jwtError.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
      const message =
        jwtError.name === 'TokenExpiredError'
          ? 'Sesi Anda telah berakhir. Silakan login kembali.'
          : 'Token autentikasi tidak valid.';
      throw new AppError(401, message, code);
    }

    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new AppError(401, 'Payload token tidak valid', 'INVALID_TOKEN');
    }

    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError(401, 'Pengguna tidak ditemukan atau sesi tidak valid', 'UNAUTHORIZED');
    }

    if (user.status !== 'ACTIVE') {
      throw new AppError(
        403,
        'Akun Anda berstatus nonaktif. Silakan hubungi Administrator.',
        'ACCOUNT_INACTIVE'
      );
    }

    // Gunakan role dan data terbaru dari database agar perubahan role/status langsung berlaku
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = authMiddleware;
