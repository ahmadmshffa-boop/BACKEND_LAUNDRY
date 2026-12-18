const AppError = require('../utils/AppError');
const db = require('../config/db');
const serviceRepository = require('../repositories/serviceRepository');

async function listServices(filters) {
  return serviceRepository.findServices(filters);
}

async function createService(payload) {
  return serviceRepository.createService(payload);
}

async function updateService(id, payload) {
  const existing = await serviceRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'Layanan tidak ditemukan', 'SERVICE_NOT_FOUND');
  }
  return serviceRepository.updateServiceById(id, payload);
}

async function updateServiceStatus(id, active) {
  const existing = await serviceRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'Layanan tidak ditemukan', 'SERVICE_NOT_FOUND');
  }
  const updated = await serviceRepository.updateServiceStatusById(id, active);
  return {
    service: updated,
    message: active ? 'Layanan berhasil diaktifkan' : 'Layanan berhasil dinonaktifkan',
  };
}

async function deleteService(id) {
  return db.withTransaction(async (connection) => {
    const existing = await serviceRepository.findById(id, connection);
    if (!existing) {
      throw new AppError(404, 'Layanan tidak ditemukan', 'SERVICE_NOT_FOUND');
    }

    const transactionCount = await serviceRepository.countTransactionsByServiceId(id, connection);
    if (transactionCount > 0) {
      throw new AppError(
        409,
        'Layanan yang sudah tercatat dalam riwayat transaksi tidak dapat dihapus. Nonaktifkan layanan sebagai gantinya.',
        'SERVICE_HAS_TRANSACTIONS',
        null,
        { transactionCount }
      );
    }

    await serviceRepository.deleteServiceById(id, connection);
    return existing;
  });
}

module.exports = {
  listServices,
  createService,
  updateService,
  updateServiceStatus,
  deleteService,
};
