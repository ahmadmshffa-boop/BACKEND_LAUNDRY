const AppError = require('../utils/AppError');
const db = require('../config/db');
const customerRepository = require('../repositories/customerRepository');
const serviceRepository = require('../repositories/serviceRepository');
const transactionRepository = require('../repositories/transactionRepository');
const whatsappService = require('./whatsappService');
const { buildTxDatePrefix, generateNextTxCode } = require('../utils/txCodeGenerator');

async function listTransactions(filters) {
  return transactionRepository.findTransactions(filters);
}

async function getTransactionDetail(id) {
  const transaction = await transactionRepository.findById(id);
  if (!transaction) {
    throw new AppError(404, 'Transaksi tidak ditemukan', 'TRANSACTION_NOT_FOUND');
  }

  const statusHistory = await transactionRepository.findStatusHistory(id);
  return {
    ...transaction,
    statusHistory,
  };
}

/**
 * Mencatat transaksi baru secara atomik:
 * validasi pelanggan & layanan aktif, generate kode nota unik, hitung total di server,
 * simpan transaksi + entri awal status 'Menunggu'.
 */
async function createTransaction(payload, actorUser) {
  const result = await db.withTransaction(async (connection) => {
    const customer = await customerRepository.findById(payload.customerId, connection);
    if (!customer) {
      throw new AppError(404, 'Pelanggan tidak ditemukan', 'CUSTOMER_NOT_FOUND');
    }

    const service = await serviceRepository.findById(payload.serviceId, connection);
    if (!service) {
      throw new AppError(404, 'Layanan tidak ditemukan', 'SERVICE_NOT_FOUND');
    }
    if (!service.active) {
      throw new AppError(
        422,
        `Layanan "${service.name}" sedang nonaktif dan tidak dapat dipilih`,
        'SERVICE_INACTIVE'
      );
    }

    const now = new Date();
    const datePrefix = buildTxDatePrefix(now);
    const latestCode = await transactionRepository.findLatestTxCodeByPrefixForUpdate(
      connection,
      datePrefix
    );
    const txCode = generateNextTxCode(latestCode, now);

    const unitPrice = service.price;
    const total = Math.round(payload.quantity * unitPrice);
    const estimatedAt = new Date(now.getTime() + service.durationHours * 60 * 60 * 1000);

    const transactionId = await transactionRepository.insertTransaction(connection, {
      code: txCode,
      customerId: customer.id,
      serviceId: service.id,
      handledByUserId: actorUser.id,
      quantity: payload.quantity,
      unitPrice,
      total,
      status: 'Menunggu',
      paymentStatus: payload.paymentStatus,
      paymentMethod: payload.paymentMethod,
      createdAt: now,
      estimatedAt,
    });

    await transactionRepository.insertStatusHistory(connection, {
      transactionId,
      status: 'Menunggu',
      note: payload.note,
      updatedByUserId: actorUser.id,
      recordedAt: now,
    });

    const created = await transactionRepository.findById(transactionId, connection);
    const statusHistory = await transactionRepository.findStatusHistory(transactionId, connection);

    return {
      ...created,
      statusHistory,
    };
  });

  // Kirim notifikasi WA secara best-effort setelah transaksi DB commit
  await whatsappService.notifyTransactionCreated(result);
  return result;
}

/**
 * Memperbarui status cucian dan mencatat audit trail secara atomik.
 */
async function updateTransactionStatus(id, { status, note }, actorUser) {
  const result = await db.withTransaction(async (connection) => {
    const existing = await transactionRepository.findByIdForUpdate(connection, id);
    if (!existing) {
      throw new AppError(404, 'Transaksi tidak ditemukan', 'TRANSACTION_NOT_FOUND');
    }

    await transactionRepository.updateTransactionStatus(connection, id, status);
    await transactionRepository.insertStatusHistory(connection, {
      transactionId: id,
      status,
      note,
      updatedByUserId: actorUser.id,
      recordedAt: new Date(),
    });

    const updated = await transactionRepository.findById(id, connection);
    const statusHistory = await transactionRepository.findStatusHistory(id, connection);

    return {
      ...updated,
      statusHistory,
    };
  });

  await whatsappService.notifyTransactionStatusUpdated(result, note);
  return result;
}

/**
 * Memperbarui status pembayaran dan metode pembayaran transaksi.
 */
async function updateTransactionPayment(id, payload) {
  const existing = await transactionRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'Transaksi tidak ditemukan', 'TRANSACTION_NOT_FOUND');
  }
  return transactionRepository.updateTransactionPayment(id, payload);
}

/**
 * Mencari data tracking publik berdasarkan kode nota (case-insensitive).
 */
async function getPublicTracking(rawCode) {
  const code = typeof rawCode === 'string' ? rawCode.trim() : '';
  if (!code) {
    throw new AppError(400, 'Nomor transaksi wajib diisi', 'INVALID_TRACKING_CODE');
  }

  const tracking = await transactionRepository.findPublicTrackingByCode(code);
  if (!tracking) {
    throw new AppError(
      404,
      `Nomor transaksi "${code}" tidak ditemukan.`,
      'TRACKING_NOT_FOUND'
    );
  }
  return tracking;
}

module.exports = {
  listTransactions,
  getTransactionDetail,
  createTransaction,
  updateTransactionStatus,
  updateTransactionPayment,
  getPublicTracking,
};
