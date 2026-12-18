const settingService = require('../services/settingService');
const { validateStoreSettingsPayload } = require('../middleware/validate');
const { sendSuccess } = require('../utils/response');

async function getStoreSettings(_req, res, next) {
  try {
    const settings = await settingService.getStoreSettings();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Konfigurasi outlet berhasil dimuat',
      data: settings,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateStoreSettings(req, res, next) {
  try {
    const payload = validateStoreSettingsPayload(req.body);
    const updated = await settingService.updateStoreSettings(payload);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Konfigurasi outlet berhasil diperbarui',
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getStoreSettings,
  updateStoreSettings,
};
