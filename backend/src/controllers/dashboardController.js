const dashboardService = require('../services/dashboardService');
const { sendSuccess } = require('../utils/response');

async function getSummary(_req, res, next) {
  try {
    const summary = await dashboardService.getSummary();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Ringkasan dashboard berhasil dimuat',
      data: summary,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getSummary,
};
