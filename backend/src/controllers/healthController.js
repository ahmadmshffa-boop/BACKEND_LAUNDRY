const db = require('../config/db');
const { sendSuccess } = require('../utils/response');

async function getHealth(_req, res, next) {
  try {
    await db.pingDatabase();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Layanan API Teteth Laundry berjalan normal',
      data: {
        status: 'UP',
        service: 'teteh-laundry-api',
        database: 'connected',
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getHealth,
};
