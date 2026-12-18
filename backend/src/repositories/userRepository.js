const db = require('../config/db');

const SAFE_ACCOUNT_COLUMNS =
  'id, username, full_name, email, user_role, account_status, created_at, updated_at';

const SORT_COLUMN_MAP = Object.freeze({
  createdAt: 'created_at',
  name: 'full_name',
  email: 'email',
});

const SORT_ORDER_MAP = Object.freeze({
  asc: 'ASC',
  desc: 'DESC',
});

function toIsoString(value) {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? new Date(value).toISOString() : null;
}

/**
 * Memetakan baris tabel `users` ke objek domain publik tanpa `password_hash`.
 */
function toPublicUser(row) {
  if (!row) {
    return null;
  }
  return {
    id: Number(row.id),
    username: row.username,
    name: row.full_name,
    email: row.email,
    role: row.user_role,
    status: row.account_status,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function escapeLikePattern(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

/**
 * Mencari akun untuk proses autentikasi (menyertakan `password_hash` khusus verifikasi login).
 */
async function findAuthByIdentifier(identifier) {
  const sql = `
    SELECT id, username, full_name, email, password_hash, user_role, account_status, created_at, updated_at
    FROM users
    WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)
    LIMIT 1
  `;
  const [rows] = await db.execute(sql, [identifier, identifier]);
  if (rows.length === 0) {
    return null;
  }
  const row = rows[0];
  return {
    ...toPublicUser(row),
    passwordHash: row.password_hash,
  };
}

/**
 * Mengambil satu akun publik berdasarkan ID.
 */
async function findById(id, conn = db) {
  const sql = `SELECT ${SAFE_ACCOUNT_COLUMNS} FROM users WHERE id = ? LIMIT 1`;
  const [rows] = await conn.execute(sql, [id]);
  return rows.length > 0 ? toPublicUser(rows[0]) : null;
}

/**
 * Mengunci dan membaca satu baris akun di dalam SQL transaction (`FOR UPDATE`).
 */
async function findByIdForUpdate(connection, id) {
  const sql = `SELECT ${SAFE_ACCOUNT_COLUMNS} FROM users WHERE id = ? FOR UPDATE`;
  const [rows] = await connection.execute(sql, [id]);
  return rows.length > 0 ? toPublicUser(rows[0]) : null;
}

/**
 * Menghitung jumlah akun ADMIN berstatus ACTIVE di dalam SQL transaction (`FOR UPDATE`).
 */
async function countActiveAdminsForUpdate(connection) {
  const sql = `
    SELECT COUNT(*) AS activeAdminCount
    FROM users
    WHERE user_role = 'ADMIN' AND account_status = 'ACTIVE'
    FOR UPDATE
  `;
  const [rows] = await connection.execute(sql);
  return Number(rows[0]?.activeAdminCount || 0);
}

/**
 * Memeriksa apakah email sudah digunakan (opsional mengecualikan ID tertentu).
 */
async function findByEmail(email, excludeId = null, conn = db) {
  let sql = `SELECT ${SAFE_ACCOUNT_COLUMNS} FROM users WHERE LOWER(email) = LOWER(?)`;
  const params = [email];
  if (excludeId !== null) {
    sql += ' AND id <> ?';
    params.push(excludeId);
  }
  sql += ' LIMIT 1';

  const [rows] = await conn.execute(sql, params);
  return rows.length > 0 ? toPublicUser(rows[0]) : null;
}

/**
 * Memeriksa apakah username sudah digunakan (opsional mengecualikan ID tertentu).
 */
async function findByUsername(username, excludeId = null, conn = db) {
  let sql = `SELECT ${SAFE_ACCOUNT_COLUMNS} FROM users WHERE LOWER(username) = LOWER(?)`;
  const params = [username];
  if (excludeId !== null) {
    sql += ' AND id <> ?';
    params.push(excludeId);
  }
  sql += ' LIMIT 1';

  const [rows] = await conn.execute(sql, params);
  return rows.length > 0 ? toPublicUser(rows[0]) : null;
}

/**
 * Mengambil daftar akun dengan search, filter role & status, sorting aman, pagination, dan ringkasan total.
 */
async function findAccounts({
  search = '',
  role = 'ALL',
  status = 'ALL',
  sortBy = 'createdAt',
  sortOrder = 'desc',
  page = 1,
  limit = 10,
}) {
  const conditions = [];
  const params = [];

  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    conditions.push('(full_name LIKE ? OR email LIKE ? OR username LIKE ?)');
    params.push(pattern, pattern, pattern);
  }

  if (role && role !== 'ALL') {
    conditions.push('user_role = ?');
    params.push(role);
  }

  if (status && status !== 'ALL') {
    conditions.push('account_status = ?');
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeSortColumn = SORT_COLUMN_MAP[sortBy] || 'created_at';
  const safeSortDirection = SORT_ORDER_MAP[sortOrder] || 'DESC';

  const safeLimit = Math.max(1, Math.min(50, Number.parseInt(limit, 10) || 10));
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeOffset = (safePage - 1) * safeLimit;

  const countSql = `SELECT COUNT(*) AS totalItems FROM users ${whereClause}`;
  const [countRows] = await db.execute(countSql, params);
  const totalItems = Number(countRows[0]?.totalItems || 0);
  const totalPages = totalItems === 0 ? 1 : Math.ceil(totalItems / safeLimit);

  const listSql = `
    SELECT ${SAFE_ACCOUNT_COLUMNS}
    FROM users
    ${whereClause}
    ORDER BY ${safeSortColumn} ${safeSortDirection}, id ${safeSortDirection}
    LIMIT ${safeLimit} OFFSET ${safeOffset}
  `;
  const [rows] = await db.execute(listSql, params);

  const summarySql = `
    SELECT
      COUNT(*) AS totalAccounts,
      COALESCE(SUM(CASE WHEN account_status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS activeAccounts,
      COALESCE(SUM(CASE WHEN account_status = 'INACTIVE' THEN 1 ELSE 0 END), 0) AS inactiveAccounts
    FROM users
  `;
  const [summaryRows] = await db.execute(summarySql);

  return {
    accounts: rows.map(toPublicUser),
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages,
    },
    summary: {
      totalAccounts: Number(summaryRows[0]?.totalAccounts || 0),
      activeAccounts: Number(summaryRows[0]?.activeAccounts || 0),
      inactiveAccounts: Number(summaryRows[0]?.inactiveAccounts || 0),
    },
  };
}

/**
 * Menyimpan akun pengguna baru dan mengembalikan data publik tanpa password_hash.
 */
async function createAccount({ username, name, email, passwordHash, role, status }, conn = db) {
  const sql = `
    INSERT INTO users (username, full_name, email, password_hash, user_role, account_status)
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  const [result] = await conn.execute(sql, [username, name, email, passwordHash, role, status]);
  return findById(result.insertId, conn);
}

/**
 * Memperbarui data profil, role, dan status akun (tidak mengubah password_hash).
 */
async function updateAccountById(connection, id, { name, email, role, status }) {
  const sql = `
    UPDATE users
    SET full_name = ?, email = ?, user_role = ?, account_status = ?
    WHERE id = ?
  `;
  await connection.execute(sql, [name, email, role, status, id]);
  return findById(id, connection);
}

/**
 * Mengubah status akun (ACTIVE / INACTIVE).
 */
async function updateStatusById(connection, id, status) {
  const sql = `
    UPDATE users
    SET account_status = ?
    WHERE id = ?
  `;
  await connection.execute(sql, [status, id]);
  return findById(id, connection);
}

module.exports = {
  toPublicUser,
  findAuthByIdentifier,
  findById,
  findByIdForUpdate,
  countActiveAdminsForUpdate,
  findByEmail,
  findByUsername,
  findAccounts,
  createAccount,
  updateAccountById,
  updateStatusById,
};
