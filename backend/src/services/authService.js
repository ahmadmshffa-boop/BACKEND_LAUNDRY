const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');
const { getEnv } = require('../config/env');
const userRepository = require('../repositories/userRepository');

function stripPasswordHash(authUser) {
  if (!authUser) {
    return null;
  }
  const { passwordHash: _ignored, ...publicUser } = authUser;
  return publicUser;
}

/**
 * Memverifikasi kredensial login dan menerbitkan JWT Bearer token jika akun ACTIVE.
 */
async function login({ identifier, password }) {
  const user = await userRepository.findAuthByIdentifier(identifier);
  if (!user) {
    throw new AppError(401, 'Username/email atau password salah.', 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'Username/email atau password salah.', 'INVALID_CREDENTIALS');
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError(
      403,
      'Akun Anda berstatus nonaktif. Silakan hubungi Administrator.',
      'ACCOUNT_INACTIVE'
    );
  }

  const { jwt: jwtConfig } = getEnv();
  if (!jwtConfig.secret) {
    throw new AppError(500, 'Konfigurasi JWT_SECRET belum tersedia', 'SERVER_CONFIG_ERROR');
  }

  const token = jwt.sign(
    {
      sub: String(user.id),
      role: user.role,
    },
    jwtConfig.secret,
    {
      expiresIn: jwtConfig.expiresIn,
    }
  );

  return {
    token,
    expiresIn: jwtConfig.expiresIn,
    user: stripPasswordHash(user),
  };
}

/**
 * Mengambil profil terbaru pengguna yang sedang login dari database.
 */
async function getProfile(userId) {
  const user = await userRepository.findById(userId);
  if (!user) {
    throw new AppError(404, 'Pengguna tidak ditemukan', 'ACCOUNT_NOT_FOUND');
  }
  return user;
}

module.exports = {
  login,
  getProfile,
};
