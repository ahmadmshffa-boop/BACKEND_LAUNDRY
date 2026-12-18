const transactionService = require('../services/transactionService');
const {
  parsePositiveId,
  validateListTransactionsQuery,
  validateCreateTransactionPayload,
  validateUpdateTransactionStatusPayload,
  validateUpdatePaymentPayload,
} = require('../middleware/validate');
const { sendSuccess } = require('../utils/response');

async function listTransactions(req, res, next) {
  try {
    const filters = validateListTransactionsQuery(req.query);
    const result = await transactionService.listTransactions(filters);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Daftar transaksi berhasil diambil',
      data: result.transactions,
      meta: { pagination: result.pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getTransactionDetail(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const detail = await transactionService.getTransactionDetail(id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Detail transaksi berhasil diambil',
      data: detail,
    });
  } catch (err) {
    return next(err);
  }
}

async function createTransaction(req, res, next) {
  try {
    const payload = validateCreateTransactionPayload(req.body);
    const created = await transactionService.createTransaction(payload, req.user);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Transaksi ${created.code} berhasil dicatat`,
      data: created,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateTransactionStatus(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const payload = validateUpdateTransactionStatusPayload(req.body);
    const updated = await transactionService.updateTransactionStatus(id, payload, req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: `Status cucian ${updated.code} diperbarui menjadi ${updated.status}`,
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateTransactionPayment(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const payload = validateUpdatePaymentPayload(req.body);
    const updated = await transactionService.updateTransactionPayment(id, payload);
    return sendSuccess(res, {
      statusCode: 200,
      message: `Pembayaran transaksi ${updated.code} berhasil diperbarui`,
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listTransactions,
  getTransactionDetail,
  createTransaction,
  updateTransactionStatus,
  updateTransactionPayment,
};
