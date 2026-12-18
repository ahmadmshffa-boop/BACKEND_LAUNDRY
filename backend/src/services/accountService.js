const bcrypt = require('bcryptjs');
const AppError = require('../utils/AppError');
const db = require('../config/db');
const userRepository = require('../repositories/userRepository');

const BCRYPT_SALT_ROUNDS = 10;

/**
 * Menghasilkan username unik dari prefix email apabila form tidak mengirimkan field username.
 */
async function resolveUniqueUsername(explicitUsername, email, conn = db) {
  if (explicitUsername) {
    const existingUsername = await userRepository.findByUsername(explicitUsername, null, conn);
    if (existingUsername) {
      throw new AppError(409, 'Username sudah digunakan oleh akun lain', 'USERNAME_ALREADY_EXISTS');
    }
    return explicitUsername;
  }

  const emailPrefix = String(email.split('@')[0] || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  const base = (emailPrefix.length >= 3 ? emailPrefix : `user${emailPrefix}`).slice(0, 40);

  let candidate = base;
  let counter = 1;
  while (await userRepository.findByUsername(candidate, null, conn)) {
    const suffix = `_${counter}`;
    candidate = `${base.slice(0, 50 - suffix.length)}${suffix}`;
    counter += 1;
  }

  return candidate;
}

/**
 * Mengambil daftar akun pengguna beserta pagination dan summary status.
 */
async function listAccounts(filters) {
  return userRepository.findAccounts(filters);
}

/**
 * Mengambil detail satu akun berdasarkan ID.
 */
async function getAccountById(id) {
  const account = await userRepository.findById(id);
  if (!account) {
    throw new AppError(404, 'Akun pengguna tidak ditemukan', 'ACCOUNT_NOT_FOUND');
  }
  return account;
}

/**
 * Membuat akun pengguna baru dengan password ter-hash bcryptjs dan proteksi email/username unik.
 */
async function createAccount({ username, name, email, password, role, status }) {
  const existingEmail = await userRepository.findByEmail(email);
  if (existingEmail) {
    throw new AppError(409, 'Email sudah terdaftar oleh akun lain', 'EMAIL_ALREADY_EXISTS');
  }

  const resolvedUsername = await resolveUniqueUsername(username, email);
  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  return userRepository.createAccount({
    username: resolvedUsername,
    name,
    email,
    passwordHash,
    role,
    status,
  });
}

/**
 * Memperbarui profil, role, dan status akun secara atomik dengan proteksi self-disable & last-admin.
 */
async function updateAccount(id, { name, email, role, status }, actorUser) {
  return db.withTransaction(async (connection) => {
    const existing = await userRepository.findByIdForUpdate(connection, id);
    if (!existing) {
      throw new AppError(404, 'Akun pengguna tidak ditemukan', 'ACCOUNT_NOT_FOUND');
    }

    const duplicateEmail = await userRepository.findByEmail(email, id, connection);
    if (duplicateEmail) {
      throw new AppError(409, 'Email sudah digunakan oleh akun lain', 'EMAIL_ALREADY_EXISTS');
    }

    if (Number(id) === Number(actorUser.id)) {
      if (status === 'INACTIVE') {
        throw new AppError(
          409,
          'Admin tidak dapat menonaktifkan akun dirinya sendiri',
          'SELF_DISABLE_FORBIDDEN'
        );
      }
      if (existing.role === 'ADMIN' && role !== 'ADMIN') {
        throw new AppError(
          409,
          'Admin tidak dapat menurunkan role akun dirinya sendiri',
          'SELF_DEMOTE_FORBIDDEN'
        );
      }
    }

    const willDeactivateOrDemoteAdmin =
      existing.role === 'ADMIN' &&
      existing.status === 'ACTIVE' &&
      (role !== 'ADMIN' || status !== 'ACTIVE');

    if (willDeactivateOrDemoteAdmin) {
      const activeAdminCount = await userRepository.countActiveAdminsForUpdate(connection);
      if (activeAdminCount <= 1) {
        throw new AppError(
          409,
          'Sistem tidak dapat menonaktifkan atau menurunkan role admin terakhir yang masih aktif',
          'LAST_ADMIN_PROTECTED'
        );
      }
    }

    return userRepository.updateAccountById(connection, id, {
      name,
      email,
      role,
      status,
    });
  });
}

/**
 * Mengaktifkan atau menonaktifkan akun secara atomik dengan proteksi self-disable & last-admin.
 */
async function updateAccountStatus(id, status, actorUser) {
  return db.withTransaction(async (connection) => {
    const existing = await userRepository.findByIdForUpdate(connection, id);
    if (!existing) {
      throw new AppError(404, 'Akun pengguna tidak ditemukan', 'ACCOUNT_NOT_FOUND');
    }

    if (status === 'INACTIVE') {
      if (Number(id) === Number(actorUser.id)) {
        throw new AppError(
          409,
          'Admin tidak dapat menonaktifkan akun dirinya sendiri',
          'SELF_DISABLE_FORBIDDEN'
        );
      }

      if (existing.role === 'ADMIN' && existing.status === 'ACTIVE') {
        const activeAdminCount = await userRepository.countActiveAdminsForUpdate(connection);
        if (activeAdminCount <= 1) {
          throw new AppError(
            409,
            'Sistem tidak dapat menonaktifkan admin terakhir yang masih aktif',
            'LAST_ADMIN_PROTECTED'
          );
        }
      }
    }

    const updatedAccount = await userRepository.updateStatusById(connection, id, status);
    return {
      account: updatedAccount,
      message:
        status === 'ACTIVE'
          ? 'Akun berhasil diaktifkan kembali'
          : 'Akun berhasil dinonaktifkan',
    };
  });
}

module.exports = {
  listAccounts,
  getAccountById,
  createAccount,
  updateAccount,
  updateAccountStatus,
};
