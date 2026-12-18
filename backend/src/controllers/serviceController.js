const serviceCatalogService = require('../services/serviceCatalogService');
const {
  parsePositiveId,
  validateListServicesQuery,
  validateServicePayload,
  validateServiceStatusPayload,
} = require('../middleware/validate');
const { sendSuccess } = require('../utils/response');

async function listServices(req, res, next) {
  try {
    const filters = validateListServicesQuery(req.query);
    const services = await serviceCatalogService.listServices(filters);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Daftar layanan berhasil diambil',
      data: services,
    });
  } catch (err) {
    return next(err);
  }
}

async function createService(req, res, next) {
  try {
    const payload = validateServicePayload(req.body);
    const created = await serviceCatalogService.createService(payload);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Layanan "${created.name}" berhasil ditambahkan`,
      data: created,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateService(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const payload = validateServicePayload(req.body);
    const updated = await serviceCatalogService.updateService(id, payload);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Data layanan berhasil diperbarui',
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateServiceStatus(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const { active } = validateServiceStatusPayload(req.body);
    const result = await serviceCatalogService.updateServiceStatus(id, active);
    return sendSuccess(res, {
      statusCode: 200,
      message: result.message,
      data: result.service,
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteService(req, res, next) {
  try {
    const id = parsePositiveId(req.params.id);
    const deleted = await serviceCatalogService.deleteService(id);
    return sendSuccess(res, {
      statusCode: 200,
      message: `Layanan "${deleted.name}" berhasil dihapus`,
      data: null,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listServices,
  createService,
  updateService,
  updateServiceStatus,
  deleteService,
};
