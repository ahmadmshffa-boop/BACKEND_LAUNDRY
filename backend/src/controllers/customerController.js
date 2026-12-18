const customerService = require('../services/customerService');
const {
  parsePositiveId,
  validateListCustomersQuery,
  validateCustomerPayload,
} = require('../middleware/validate');
const { sendSuccess } = require('../utils/response');

async function listCustomers(req, res, next) {
  try {
    const filters = validateListCustomersQuery(req.query);
    const result = await customerService.listCustomers(filters);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Daftar pelanggan berhasil diambil',
      data: result.customers,
      meta: { pagination: result.pagination },
    });
  } catch (err) {
    return next(err);
  }
}

async function getCustomerDetail(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const customer = await customerService.getCustomerDetail(id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Detail pelanggan berhasil diambil',
      data: customer,
    });
  } catch (err) {
    return next(err);
  }
}

async function createCustomer(req, res, next) {
  try {
    const payload = validateCustomerPayload(req.body);
    const created = await customerService.createCustomer(payload);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Pelanggan "${created.name}" berhasil ditambahkan`,
      data: created,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateCustomer(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const payload = validateCustomerPayload(req.body);
    const updated = await customerService.updateCustomer(id, payload);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Data pelanggan berhasil diperbarui',
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteCustomer(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const deleted = await customerService.deleteCustomer(id);
    return sendSuccess(res, {
      statusCode: 200,
      message: `Pelanggan "${deleted.name}" berhasil dihapus`,
      data: null,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listCustomers,
  getCustomerDetail,
  createCustomer,
  updateCustomer,
  deleteCustomer,
};
