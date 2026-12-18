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

function toCustomerDto(row) {
  if (!row) {
    return null;
  }
  return {
    id: Number(row.id),
    name: row.customer_name,
    phone: row.phone_number,
    address: row.street_address || '',
    ...(row.transaction_count !== undefined
      ? { transactionCount: Number(row.transaction_count || 0) }
      : {}),
    ...(row.total_spent !== undefined ? { totalSpent: Number(row.total_spent || 0) } : {}),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

/**
 * Mengambil daftar pelanggan beserta jumlah transaksi dan total belanja.
 */
async function findCustomers({ search = '', page = 1, limit = 20 }) {
  const conditions = [];
  const params = [];

  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    conditions.push('(c.customer_name LIKE ? OR c.phone_number LIKE ? OR c.street_address LIKE ?)');
    params.push(pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Math.max(1, Math.min(50, Number.parseInt(limit, 10) || 20));
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeOffset = (safePage - 1) * safeLimit;

  const countSql = `SELECT COUNT(*) AS totalItems FROM customers c ${whereClause}`;
  const [countRows] = await db.execute(countSql, params);
  const totalItems = Number(countRows[0]?.totalItems || 0);
  const totalPages = totalItems === 0 ? 1 : Math.ceil(totalItems / safeLimit);

  const listSql = `
    SELECT
      c.id,
      c.customer_name,
      c.phone_number,
      c.street_address,
      c.created_at,
      c.updated_at,
      COUNT(t.id) AS transaction_count,
      COALESCE(SUM(t.total_amount), 0) AS total_spent
    FROM customers c
    LEFT JOIN transactions t ON t.customer_id = c.id
    ${whereClause}
    GROUP BY c.id
    ORDER BY c.created_at DESC, c.id DESC
    LIMIT ${safeLimit} OFFSET ${safeOffset}
  `;
  const [rows] = await db.execute(listSql, params);

  return {
    customers: rows.map(toCustomerDto),
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages,
    },
  };
}

/**
 * Mengambil detail satu pelanggan berdasarkan ID.
 */
async function findById(id, conn = db) {
  const sql = `
    SELECT
      c.id,
      c.customer_name,
      c.phone_number,
      c.street_address,
      c.created_at,
      c.updated_at,
      COUNT(t.id) AS transaction_count,
      COALESCE(SUM(t.total_amount), 0) AS total_spent
    FROM customers c
    LEFT JOIN transactions t ON t.customer_id = c.id
    WHERE c.id = ?
    GROUP BY c.id
    LIMIT 1
  `;
  const [rows] = await conn.execute(sql, [id]);
  return rows.length > 0 ? toCustomerDto(rows[0]) : null;
}

/**
 * Mengambil daftar riwayat transaksi milik pelanggan tertentu.
 */
async function findTransactionsByCustomerId(customerId) {
  const sql = `
    SELECT
      t.id,
      t.tx_code AS code,
      t.service_id AS serviceId,
      s.service_name AS serviceName,
      t.qty_amount AS quantity,
      s.unit_type AS unit,
      t.total_amount AS total,
      t.tx_status AS status,
      t.payment_status AS paymentStatus,
      t.payment_method AS paymentMethod,
      t.created_at AS createdAt,
      t.estimated_at AS estimatedAt
    FROM transactions t
    INNER JOIN services s ON s.id = t.service_id
    WHERE t.customer_id = ?
    ORDER BY t.created_at DESC, t.id DESC
  `;
  const [rows] = await db.execute(sql, [customerId]);
  return rows.map((row) => ({
    id: Number(row.id),
    code: row.code,
    serviceId: Number(row.serviceId),
    serviceName: row.serviceName,
    quantity: Number(row.quantity),
    unit: row.unit,
    total: Number(row.total),
    status: row.status,
    paymentStatus: row.paymentStatus,
    paymentMethod: row.paymentMethod,
    createdAt: toIsoString(row.createdAt),
    estimatedAt: toIsoString(row.estimatedAt),
  }));
}

/**
 * Menambahkan pelanggan baru.
 */
async function createCustomer({ name, phone, address }, conn = db) {
  const sql = `
    INSERT INTO customers (customer_name, phone_number, street_address)
    VALUES (?, ?, ?)
  `;
  const [result] = await conn.execute(sql, [name, phone, address || null]);
  return findById(result.insertId, conn);
}

/**
 * Memperbarui data pelanggan.
 */
async function updateCustomerById(id, { name, phone, address }, conn = db) {
  const sql = `
    UPDATE customers
    SET customer_name = ?, phone_number = ?, street_address = ?
    WHERE id = ?
  `;
  await conn.execute(sql, [name, phone, address || null, id]);
  return findById(id, conn);
}

/**
 * Menghitung jumlah transaksi yang terkait dengan pelanggan (untuk proteksi hapus).
 */
async function countTransactionsByCustomerId(customerId, conn = db) {
  const sql = 'SELECT COUNT(*) AS transactionCount FROM transactions WHERE customer_id = ?';
  const [rows] = await conn.execute(sql, [customerId]);
  return Number(rows[0]?.transactionCount || 0);
}

/**
 * Menghapus pelanggan berdasarkan ID.
 */
async function deleteCustomerById(id, conn = db) {
  const sql = 'DELETE FROM customers WHERE id = ?';
  const [result] = await conn.execute(sql, [id]);
  return result.affectedRows > 0;
}

module.exports = {
  findCustomers,
  findById,
  findTransactionsByCustomerId,
  createCustomer,
  updateCustomerById,
  countTransactionsByCustomerId,
  deleteCustomerById,
};
