const db = require('../config/db');

const WORKFLOW_STATUSES = [
  'Menunggu',
  'Dicuci',
  'Dikeringkan',
  'Disetrika',
  'Siap Diambil',
  'Selesai/Diserahkan',
];

function toIsoString(value) {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value ? new Date(value).toISOString() : null;
}

/**
 * Mengambil KPI ringkasan dashboard, distribusi status cucian, dan 5 transaksi terbaru.
 */
async function getDashboardSummary() {
  const kpiSql = `
    SELECT
      COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END), 0) AS todayTransactionsCount,
      COALESCE(SUM(CASE WHEN payment_status = 'Lunas' THEN total_amount ELSE 0 END), 0) AS revenuePaid,
      COALESCE(SUM(CASE WHEN tx_status NOT IN ('Siap Diambil', 'Selesai/Diserahkan') THEN 1 ELSE 0 END), 0) AS activeCount,
      COALESCE(SUM(CASE WHEN tx_status = 'Siap Diambil' THEN 1 ELSE 0 END), 0) AS readyCount
    FROM transactions
  `;
  const [kpiRows] = await db.execute(kpiSql);
  const kpi = kpiRows[0] || {};

  const breakdownSql = `
    SELECT tx_status AS status, COUNT(*) AS count
    FROM transactions
    GROUP BY tx_status
  `;
  const [breakdownRows] = await db.execute(breakdownSql);
  const countByStatus = new Map(
    breakdownRows.map((row) => [row.status, Number(row.count || 0)])
  );

  const workflowBreakdown = WORKFLOW_STATUSES.map((status) => ({
    status,
    count: countByStatus.get(status) || 0,
  }));

  const recentSql = `
    SELECT
      t.id,
      t.tx_code AS code,
      t.customer_id AS customerId,
      c.customer_name AS customerName,
      t.service_id AS serviceId,
      s.service_name AS serviceName,
      t.qty_amount AS quantity,
      s.unit_type AS unit,
      t.total_amount AS total,
      t.tx_status AS status,
      t.payment_status AS paymentStatus,
      t.created_at AS createdAt
    FROM transactions t
    INNER JOIN customers c ON c.id = t.customer_id
    INNER JOIN services s ON s.id = t.service_id
    ORDER BY t.created_at DESC, t.id DESC
    LIMIT 5
  `;
  const [recentRows] = await db.execute(recentSql);

  return {
    kpis: {
      todayTransactionsCount: Number(kpi.todayTransactionsCount || 0),
      revenuePaid: Number(kpi.revenuePaid || 0),
      activeCount: Number(kpi.activeCount || 0),
      readyCount: Number(kpi.readyCount || 0),
    },
    workflowBreakdown,
    recentTransactions: recentRows.map((row) => ({
      id: Number(row.id),
      code: row.code,
      customerId: Number(row.customerId),
      customerName: row.customerName,
      serviceId: Number(row.serviceId),
      serviceName: row.serviceName,
      quantity: Number(row.quantity),
      unit: row.unit,
      total: Number(row.total),
      status: row.status,
      paymentStatus: row.paymentStatus,
      createdAt: toIsoString(row.createdAt),
    })),
  };
}

module.exports = {
  WORKFLOW_STATUSES,
  getDashboardSummary,
};
