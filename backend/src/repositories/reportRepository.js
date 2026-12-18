const db = require('../config/db');

function toIsoString(value) {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? new Date(value).toISOString() : null;
}

/**
 * Mengambil ringkasan keuangan dan daftar transaksi berdasarkan rentang tanggal.
 */
async function getTransactionsReport({ startDate = null, endDate = null }) {
  const conditions = [];
  const params = [];

  if (startDate) {
    conditions.push('t.created_at >= ?');
    params.push(`${startDate} 00:00:00`);
  }

  if (endDate) {
    conditions.push('t.created_at <= ?');
    params.push(`${endDate} 23:59:59`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const summarySql = `
    SELECT
      COUNT(*) AS totalTransactions,
      COALESCE(SUM(CASE WHEN t.payment_status = 'Lunas' THEN t.total_amount ELSE 0 END), 0) AS paidRevenue,
      COALESCE(SUM(CASE WHEN t.payment_status IN ('Belum Bayar', 'DP') THEN t.total_amount ELSE 0 END), 0) AS unpaidReceivable
    FROM transactions t
    ${whereClause}
  `;
  const [summaryRows] = await db.execute(summarySql, params);
  const summary = summaryRows[0] || {};

  const listSql = `
    SELECT
      t.id,
      t.tx_code AS code,
      t.created_at AS createdAt,
      c.customer_name AS customerName,
      s.service_name AS serviceName,
      t.qty_amount AS quantity,
      s.unit_type AS unit,
      t.total_amount AS total,
      t.tx_status AS status,
      t.payment_status AS paymentStatus,
      t.payment_method AS paymentMethod
    FROM transactions t
    INNER JOIN customers c ON c.id = t.customer_id
    INNER JOIN services s ON s.id = t.service_id
    ${whereClause}
    ORDER BY t.created_at DESC, t.id DESC
  `;
  const [rows] = await db.execute(listSql, params);

  return {
    summary: {
      totalTransactions: Number(summary.totalTransactions || 0),
      paidRevenue: Number(summary.paidRevenue || 0),
      unpaidReceivable: Number(summary.unpaidReceivable || 0),
    },
    transactions: rows.map((row) => ({
      id: Number(row.id),
      code: row.code,
      createdAt: toIsoString(row.createdAt),
      customerName: row.customerName,
      serviceName: row.serviceName,
      quantity: Number(row.quantity),
      unit: row.unit,
      total: Number(row.total),
      status: row.status,
      paymentStatus: row.paymentStatus,
      paymentMethod: row.paymentMethod,
    })),
  };
}

module.exports = {
  getTransactionsReport,
};
