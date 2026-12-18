const mysql = require('mysql2/promise');
const { getEnv } = require('./env');

const POOL_SYMBOL = Symbol.for('teteh.laundry.mysql.pool');

function createPoolInstance() {
  const { db } = getEnv();
  const poolConfig = {
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
    database: db.database,
    waitForConnections: true,
    connectionLimit: db.connectionLimit,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    charset: 'utf8mb4',
    timezone: 'Z',
  };

  if (db.ssl) {
    poolConfig.ssl = {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
    };
  }

  return mysql.createPool(poolConfig);
}

/**
 * Mengembalikan singleton MySQL connection pool (aman untuk server lokal dan Vercel serverless).
 */
function getPool() {
  if (!globalThis[POOL_SYMBOL]) {
    globalThis[POOL_SYMBOL] = createPoolInstance();
  }
  return globalThis[POOL_SYMBOL];
}

/**
 * Menjalankan query SQL terparameter pada pool.
 */
async function execute(sql, params = []) {
  const pool = getPool();
  return pool.execute(sql, params);
}

/**
 * Menjalankan callback di dalam transaksi SQL atomik (BEGIN / COMMIT / ROLLBACK).
 */
async function withTransaction(callback) {
  const pool = getPool();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (err) {
    try {
      await connection.rollback();
    } catch (_) {
      // Abaikan error rollback agar error utama tetap diteruskan
    }
    throw err;
  } finally {
    connection.release();
  }
}

/**
 * Memverifikasi konektivitas database MySQL.
 */
async function pingDatabase() {
  await execute('SELECT 1 AS ok');
  return true;
}

/**
 * Menutup pool koneksi (untuk graceful shutdown / pengujian).
 */
async function closePool() {
  if (globalThis[POOL_SYMBOL]) {
    const pool = globalThis[POOL_SYMBOL];
    globalThis[POOL_SYMBOL] = null;
    await pool.end();
  }
}

module.exports = {
  getPool,
  execute,
  withTransaction,
  pingDatabase,
  closePool,
};
