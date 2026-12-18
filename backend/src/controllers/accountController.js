const accountService = require('../services/accountService');
const {
  parsePositiveId,
  validateListAccountsQuery,
  validateCreateAccountPayload,
  validateUpdateAccountPayload,
  validateUpdateStatusPayload,
} = require('../middleware/validate');
const { sendSuccess } = require('../utils/response');

async function listAccounts(req, res, next) {
  try {
    const filters = validateListAccountsQuery(req.query);
    const result = await accountService.listAccounts(filters);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Daftar akun berhasil diambil',
      data: result.accounts,
      meta: {
        pagination: result.pagination,
        summary: result.summary,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function createAccount(req, res, next) {
  try {
    const payload = validateCreateAccountPayload(req.body);
    const createdAccount = await accountService.createAccount(payload);

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Akun berhasil ditambahkan',
      data: createdAccount,
    });
  } catch (err) {
    return next(err);
  }
}

async function getAccountDetail(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const account = await accountService.getAccountById(id);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Detail akun berhasil diambil',
      data: account,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateAccount(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const payload = validateUpdateAccountPayload(req.body);
    const updatedAccount = await accountService.updateAccount(id, payload, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Data akun berhasil diperbarui',
      data: updatedAccount,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateAccountStatus(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const { status } = validateUpdateStatusPayload(req.body);
    const result = await accountService.updateAccountStatus(id, status, req.user);

    return sendSuccess(res, {
      statusCode: 200,
      message: result.message,
      data: result.account,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listAccounts,
  createAccount,
  getAccountDetail,
  updateAccount,
  updateAccountStatus,
};
