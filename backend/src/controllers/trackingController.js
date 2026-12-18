const transactionService = require('../services/transactionService');
const { sendSuccess } = require('../utils/response');

async function getTrackingByCode(req, res, next) {
  try {
    const tracking = await transactionService.getPublicTracking(req.params.code);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Data tracking cucian ditemukan',
      data: tracking,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getTrackingByCode,
};
