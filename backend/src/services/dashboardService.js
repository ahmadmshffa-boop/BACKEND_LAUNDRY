const dashboardRepository = require('../repositories/dashboardRepository');

/**
 * Mengambil ringkasan KPI dashboard, distribusi status, dan transaksi terbaru.
 */
async function getSummary() {
  return dashboardRepository.getDashboardSummary();
}

module.exports = {
  getSummary,
};
