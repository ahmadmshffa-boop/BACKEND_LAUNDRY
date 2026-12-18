const reportService = require('../services/reportService');
const { validateReportDateRangeQuery } = require('../middleware/validate');
const { sendSuccess } = require('../utils/response');

async function getTransactionsReport(req, res, next) {
  try {
    const dateRange = validateReportDateRangeQuery(req.query);
    const report = await reportService.getTransactionsReport(dateRange);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Laporan transaksi berhasil dimuat',
      data: report,
      meta: {
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function exportTransactionsReportCsv(req, res, next) {
  try {
    const dateRange = validateReportDateRangeQuery(req.query);
    const csvContent = await reportService.exportTransactionsCsv(dateRange);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="laporan-laundry.csv"');
    return res.status(200).send(csvContent);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getTransactionsReport,
  exportTransactionsReportCsv,
};
