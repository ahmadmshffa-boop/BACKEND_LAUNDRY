const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const { getEnv } = require('../src/config/env');

function resolveDemoSqlPath() {
  const candidates = [
    path.resolve(__dirname, '../../database/demoData.sql'),
    path.resolve(__dirname, '../../sot_backend/database/demoData.sql'),
  ];

  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) {
    throw new Error('File database/demoData.sql tidak ditemukan.');
  }
  return found;
}

async function runSeed() {
  const { db } = getEnv();
  const sqlPath = resolveDemoSqlPath();
  const rawSql = fs.readFileSync(sqlPath, 'utf8');

  const connectionConfig = {
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
    multipleStatements: true,
    charset: 'utf8mb4',
  };

  if (db.ssl) {
    connectionConfig.ssl = {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
    };
  }

  const connection = await mysql.createConnection(connectionConfig);

  try {
    await connection.query(rawSql);

    const defaultPasswordHash = await bcrypt.hash('laundry123', 10);
    await connection.execute(
      `UPDATE users SET password_hash = ? WHERE username IN ('admin', 'pegawai') AND password_hash LIKE '$2b$10$PLACEHOLDER%'`,
      [defaultPasswordHash]
    );

    console.log('Inisialisasi schema demoData.sql dan hash bcryptjs default berhasil.');
  } finally {
    await connection.end();
  }
}

runSeed().catch((err) => {
  console.error('Gagal menjalankan seed database:', err.message);
  process.exit(1);
});
