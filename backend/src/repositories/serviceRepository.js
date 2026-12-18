const db = require('../config/db');

function toIsoString(value) {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? new Date(value).toISOString() : null;
}

function escapeLikePattern(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

function toServiceDto(row) {
  if (!row) {
    return null;
  }
  return {
    id: Number(row.id),
    name: row.service_name,
    unit: row.unit_type,
    price: Number(row.unit_price),
    durationHours: Number(row.duration_hours),
    active: Boolean(row.is_active),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

/**
 * Mengambil daftar layanan dengan filter pencarian dan status aktif.
 */
async function findServices({ search = '', activeOnly = false }) {
  const conditions = [];
  const params = [];

  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    conditions.push('service_name LIKE ?');
    params.push(pattern);
  }

  if (activeOnly) {
    conditions.push('is_active = 1');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT id, service_name, unit_type, unit_price, duration_hours, is_active, created_at, updated_at
    FROM services
    ${whereClause}
    ORDER BY id ASC
  `;
  const [rows] = await db.execute(sql, params);
  return rows.map(toServiceDto);
}

/**
 * Mengambil detail satu layanan berdasarkan ID.
 */
async function findById(id, conn = db) {
  const sql = `
    SELECT id, service_name, unit_type, unit_price, duration_hours, is_active, created_at, updated_at
    FROM services
    WHERE id = ?
    LIMIT 1
  `;
  const [rows] = await conn.execute(sql, [id]);
  return rows.length > 0 ? toServiceDto(rows[0]) : null;
}

/**
 * Menambahkan layanan baru.
 */
async function createService({ name, unit, price, durationHours, active }, conn = db) {
  const sql = `
    INSERT INTO services (service_name, unit_type, unit_price, duration_hours, is_active)
    VALUES (?, ?, ?, ?, ?)
  `;
  const [result] = await conn.execute(sql, [name, unit, price, durationHours, active ? 1 : 0]);
  return findById(result.insertId, conn);
}

/**
 * Memperbarui data layanan.
 */
async function updateServiceById(id, { name, unit, price, durationHours, active }, conn = db) {
  const sql = `
    UPDATE services
    SET service_name = ?, unit_type = ?, unit_price = ?, duration_hours = ?, is_active = ?
    WHERE id = ?
  `;
  await conn.execute(sql, [name, unit, price, durationHours, active ? 1 : 0, id]);
  return findById(id, conn);
}

/**
 * Mengubah status aktif layanan.
 */
async function updateServiceStatusById(id, active, conn = db) {
  const sql = 'UPDATE services SET is_active = ? WHERE id = ?';
  await conn.execute(sql, [active ? 1 : 0, id]);
  return findById(id, conn);
}

/**
 * Menghitung jumlah transaksi yang menggunakan layanan ini (untuk proteksi hapus).
 */
async function countTransactionsByServiceId(serviceId, conn = db) {
  const sql = 'SELECT COUNT(*) AS transactionCount FROM transactions WHERE service_id = ?';
  const [rows] = await conn.execute(sql, [serviceId]);
  return Number(rows[0]?.transactionCount || 0);
}

/**
 * Menghapus layanan berdasarkan ID.
 */
async function deleteServiceById(id, conn = db) {
  const sql = 'DELETE FROM services WHERE id = ?';
  const [result] = await conn.execute(sql, [id]);
  return result.affectedRows > 0;
}

module.exports = {
  findServices,
  findById,
  createService,
  updateServiceById,
  updateServiceStatusById,
  countTransactionsByServiceId,
  deleteServiceById,
};
