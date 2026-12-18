const reportRepository = require('../repositories/reportRepository');
const { exportTransactionsToCsv } = require('../utils/csvExporter');

async function getTransactionsReport(dateRange) {
  return reportRepository.getTransactionsReport(dateRange);
}

async function exportTransactionsCsv(dateRange) {
  const report = await reportRepository.getTransactionsReport(dateRange);
  return exportTransactionsToCsv(report.transactions);
}

module.exports = {
  getTransactionsReport,
  exportTransactionsCsv,
};
