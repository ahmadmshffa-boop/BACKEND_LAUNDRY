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

function toTransactionDto(row) {
  if (!row) {
    return null;
  }
  return {
    id: Number(row.id),
    code: row.tx_code,
    customerId: Number(row.customer_id),
    customer: {
      id: Number(row.customer_id),
      name: row.customer_name,
      phone: row.phone_number,
      address: row.street_address || '',
    },
    serviceId: Number(row.service_id),
    service: {
      id: Number(row.service_id),
      name: row.service_name,
      unit: row.unit_type,
      price: Number(row.unit_price),
    },
    quantity: Number(row.qty_amount),
    unitPrice: Number(row.unit_price_snapshot),
    total: Number(row.total_amount),
    status: row.tx_status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    createdAt: toIsoString(row.created_at),
    estimatedAt: toIsoString(row.estimated_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function toHistoryDto(row) {
  return {
    id: Number(row.id),
    status: row.recorded_status,
    note: row.status_note,
    at: toIsoString(row.recorded_at),
  };
}

/**
 * Mengambil daftar transaksi dengan search, filter status & paymentStatus, serta pagination.
 */
async function findTransactions({
  search = '',
  status = 'Semua',
  paymentStatus = 'Semua',
  page = 1,
  limit = 20,
}) {
  const conditions = [];
  const params = [];

  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    conditions.push(
      '(t.tx_code LIKE ? OR c.customer_name LIKE ? OR s.service_name LIKE ? OR t.tx_status LIKE ?)'
    );
    params.push(pattern, pattern, pattern, pattern);
  }

  if (status && status !== 'Semua') {
    conditions.push('t.tx_status = ?');
    params.push(status);
  }

  if (paymentStatus && paymentStatus !== 'Semua') {
    conditions.push('t.payment_status = ?');
    params.push(paymentStatus);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const safeLimit = Math.max(1, Math.min(50, Number.parseInt(limit, 10) || 20));
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeOffset = (safePage - 1) * safeLimit;

  const countSql = `
    SELECT COUNT(*) AS totalItems
    FROM transactions t
    INNER JOIN customers c ON c.id = t.customer_id
    INNER JOIN services s ON s.id = t.service_id
    ${whereClause}
  `;
  const [countRows] = await db.execute(countSql, params);
  const totalItems = Number(countRows[0]?.totalItems || 0);
  const totalPages = totalItems === 0 ? 1 : Math.ceil(totalItems / safeLimit);

  const listSql = `
    SELECT
      t.id,
      t.tx_code,
      t.customer_id,
      c.customer_name,
      c.phone_number,
      c.street_address,
      t.service_id,
      s.service_name,
      s.unit_type,
      s.unit_price,
      t.qty_amount,
      t.unit_price_snapshot,
      t.total_amount,
      t.tx_status,
      t.payment_status,
      t.payment_method,
      t.created_at,
      t.estimated_at,
      t.updated_at
    FROM transactions t
    INNER JOIN customers c ON c.id = t.customer_id
    INNER JOIN services s ON s.id = t.service_id
    ${whereClause}
    ORDER BY t.created_at DESC, t.id DESC
    LIMIT ${safeLimit} OFFSET ${safeOffset}
  `;
  const [rows] = await db.execute(listSql, params);

  return {
    transactions: rows.map(toTransactionDto),
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages,
    },
  };
}

/**
 * Mengambil detail satu transaksi berdasarkan ID.
 */
async function findById(id, conn = db) {
  const sql = `
    SELECT
      t.id,
      t.tx_code,
      t.customer_id,
      c.customer_name,
      c.phone_number,
      c.street_address,
      t.service_id,
      s.service_name,
      s.unit_type,
      s.unit_price,
      t.qty_amount,
      t.unit_price_snapshot,
      t.total_amount,
      t.tx_status,
      t.payment_status,
      t.payment_method,
      t.created_at,
      t.estimated_at,
      t.updated_at
    FROM transactions t
    INNER JOIN customers c ON c.id = t.customer_id
    INNER JOIN services s ON s.id = t.service_id
    WHERE t.id = ?
    LIMIT 1
  `;
  const [rows] = await conn.execute(sql, [id]);
  return rows.length > 0 ? toTransactionDto(rows[0]) : null;
}

/**
 * Mengunci baris transaksi di dalam SQL transaction (`FOR UPDATE`).
 */
async function findByIdForUpdate(connection, id) {
  const sql = 'SELECT id, tx_code, tx_status FROM transactions WHERE id = ? FOR UPDATE';
  const [rows] = await connection.execute(sql, [id]);
  return rows.length > 0 ? rows[0] : null;
}

/**
 * Mengambil histori status transaksi secara kronologis.
 */
async function findStatusHistory(transactionId, conn = db) {
  const sql = `
    SELECT id, recorded_status, status_note, recorded_at
    FROM transaction_status_histories
    WHERE transaction_id = ?
    ORDER BY recorded_at ASC, id ASC
  `;
  const [rows] = await conn.execute(sql, [transactionId]);
  return rows.map(toHistoryDto);
}

/**
 * Mengambil kode transaksi terbesar pada tanggal tertentu dengan row lock (`FOR UPDATE`).
 */
async function findLatestTxCodeByPrefixForUpdate(connection, prefix) {
  const sql = `
    SELECT tx_code
    FROM transactions
    WHERE tx_code LIKE ?
    ORDER BY tx_code DESC
    LIMIT 1
    FOR UPDATE
  `;
  const [rows] = await connection.execute(sql, [`${prefix}%`]);
  return rows.length > 0 ? rows[0].tx_code : null;
}

/**
 * Menyimpan transaksi baru ke tabel `transactions`.
 */
async function insertTransaction(
  connection,
  {
    code,
    customerId,
    serviceId,
    handledByUserId,
    quantity,
    unitPrice,
    total,
    status,
    paymentStatus,
    paymentMethod,
    createdAt,
    estimatedAt,
  }
) {
  const sql = `
    INSERT INTO transactions (
      tx_code, customer_id, service_id, handled_by_user_id,
      qty_amount, unit_price_snapshot, total_amount,
      tx_status, payment_status, payment_method,
      created_at, estimated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const [result] = await connection.execute(sql, [
    code,
    customerId,
    serviceId,
    handledByUserId,
    quantity,
    unitPrice,
    total,
    status,
    paymentStatus,
    paymentMethod,
    createdAt,
    estimatedAt,
  ]);
  return result.insertId;
}

/**
 * Menyisipkan entri riwayat status baru pada `transaction_status_histories`.
 */
async function insertStatusHistory(
  connection,
  { transactionId, status, note, updatedByUserId, recordedAt }
) {
  const sql = `
    INSERT INTO transaction_status_histories (
      transaction_id, recorded_status, status_note, updated_by_user_id, recorded_at
    )
    VALUES (?, ?, ?, ?, ?)
  `;
  await connection.execute(sql, [transactionId, status, note, updatedByUserId, recordedAt]);
}

/**
 * Memperbarui status cucian pada `transactions`.
 */
async function updateTransactionStatus(connection, id, status) {
  const sql = 'UPDATE transactions SET tx_status = ? WHERE id = ?';
  await connection.execute(sql, [status, id]);
}

/**
 * Memperbarui status dan metode pembayaran transaksi.
 */
async function updateTransactionPayment(id, { paymentStatus, paymentMethod }, conn = db) {
  const sql = 'UPDATE transactions SET payment_status = ?, payment_method = ? WHERE id = ?';
  await conn.execute(sql, [paymentStatus, paymentMethod, id]);
  return findById(id, conn);
}

/**
 * Mencari transaksi untuk tracking publik (tanpa data alamat/telepon sensitif).
 */
async function findPublicTrackingByCode(code) {
  const sql = `
    SELECT
      t.id,
      t.tx_code,
      c.customer_name,
      s.service_name,
      s.unit_type,
      t.qty_amount,
      t.unit_price_snapshot,
      t.total_amount,
      t.tx_status,
      t.payment_status,
      t.payment_method,
      t.created_at,
      t.estimated_at
    FROM transactions t
    INNER JOIN customers c ON c.id = t.customer_id
    INNER JOIN services s ON s.id = t.service_id
    WHERE LOWER(t.tx_code) = LOWER(?)
    LIMIT 1
  `;
  const [rows] = await db.execute(sql, [code]);
  if (rows.length === 0) {
    return null;
  }

  const row = rows[0];
  const history = await findStatusHistory(row.id);

  return {
    id: Number(row.id),
    code: row.tx_code,
    customerName: row.customer_name,
    serviceName: row.service_name,
    unit: row.unit_type,
    quantity: Number(row.qty_amount),
    unitPrice: Number(row.unit_price_snapshot),
    total: Number(row.total_amount),
    status: row.tx_status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    createdAt: toIsoString(row.created_at),
    estimatedAt: toIsoString(row.estimated_at),
    statusHistory: history.map((item) => ({
      status: item.status,
      at: item.at,
      note: item.note,
    })),
  };
}

module.exports = {
  findTransactions,
  findById,
  findByIdForUpdate,
  findStatusHistory,
  findLatestTxCodeByPrefixForUpdate,
  insertTransaction,
  insertStatusHistory,
  updateTransactionStatus,
  updateTransactionPayment,
  findPublicTrackingByCode,
};
