const AppError = require('../utils/AppError');
const settingRepository = require('../repositories/settingRepository');

async function getStoreSettings() {
  const settings = await settingRepository.getPrimaryOutletSetting();
  if (!settings) {
    throw new AppError(404, 'Konfigurasi outlet belum tersedia', 'STORE_SETTINGS_NOT_FOUND');
  }
  return settings;
}

async function updateStoreSettings(payload) {
  const existing = await settingRepository.getPrimaryOutletSetting();
  if (!existing) {
    throw new AppError(404, 'Konfigurasi outlet belum tersedia', 'STORE_SETTINGS_NOT_FOUND');
  }
  return settingRepository.updatePrimaryOutletSetting(payload);
}

module.exports = {
  getStoreSettings,
  updateStoreSettings,
};
