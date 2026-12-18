const AppError = require('../utils/AppError');

const ALLOWED_ROLES = ['ADMIN', 'STAFF'];
const ALLOWED_STATUSES = ['ACTIVE', 'INACTIVE'];
const ALLOWED_SORT_BY = ['createdAt', 'name', 'email'];
const ALLOWED_SORT_ORDER = ['asc', 'desc'];
const ALLOWED_SERVICE_UNITS = ['kg', 'item'];
const ALLOWED_TX_STATUSES = [
  'Menunggu',
  'Dicuci',
  'Dikeringkan',
  'Disetrika',
  'Siap Diambil',
  'Selesai/Diserahkan',
];
const ALLOWED_PAYMENT_STATUSES = ['Belum Bayar', 'DP', 'Lunas'];
const ALLOWED_PAYMENT_METHODS = ['Tunai', 'Transfer', 'QRIS'];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,50}$/;
const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PASSWORD_LETTER_REGEX = /[A-Za-z]/;
const PASSWORD_NUMBER_REGEX = /[0-9]/;

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function buildValidationError(errors, statusCode = 422, message = 'Validasi input gagal') {
  return new AppError(statusCode, message, 'VALIDATION_ERROR', errors);
}

/**
 * Validasi parameter ID bilangan bulat positif.
 */
function parsePositiveId(rawId, fieldName = 'id') {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0 || String(rawId).trim() !== String(id)) {
    throw buildValidationError(
      [{ field: fieldName, message: 'ID akun harus berupa angka bulat positif' }],
      400,
      'Parameter ID tidak valid'
    );
  }
  return id;
}

/**
 * Validasi payload login (POST /auth/login).
 */
function validateLoginPayload(body = {}) {
  const errors = [];
  const rawIdentifier = body.identifier ?? body.email ?? body.username;

  if (!isNonEmptyString(rawIdentifier)) {
    errors.push({ field: 'identifier', message: 'Username atau email wajib diisi' });
  }
  if (!isNonEmptyString(body.password)) {
    errors.push({ field: 'password', message: 'Password wajib diisi' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 400, 'Kredensial login belum lengkap');
  }

  return {
    identifier: rawIdentifier.trim(),
    password: body.password,
  };
}

/**
 * Validasi query daftar akun (GET /admin/accounts).
 */
function validateListAccountsQuery(query = {}) {
  const errors = [];

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const rawRole = typeof query.role === 'string' ? query.role.trim().toUpperCase() : 'ALL';
  const rawStatus = typeof query.status === 'string' ? query.status.trim().toUpperCase() : 'ALL';
  const sortBy = typeof query.sortBy === 'string' && query.sortBy.trim() ? query.sortBy.trim() : 'createdAt';
  const sortOrder =
    typeof query.sortOrder === 'string' && query.sortOrder.trim()
      ? query.sortOrder.trim().toLowerCase()
      : 'desc';

  if (rawRole !== 'ALL' && !ALLOWED_ROLES.includes(rawRole)) {
    errors.push({ field: 'role', message: 'Filter role hanya boleh ALL, ADMIN, atau STAFF' });
  }

  if (rawStatus !== 'ALL' && !ALLOWED_STATUSES.includes(rawStatus)) {
    errors.push({ field: 'status', message: 'Filter status hanya boleh ALL, ACTIVE, atau INACTIVE' });
  }

  if (!ALLOWED_SORT_BY.includes(sortBy)) {
    errors.push({ field: 'sortBy', message: 'Parameter sortBy tidak valid' });
  }

  if (!ALLOWED_SORT_ORDER.includes(sortOrder)) {
    errors.push({ field: 'sortOrder', message: 'Parameter sortOrder harus asc atau desc' });
  }

  const page = query.page === undefined || query.page === '' ? 1 : Number(query.page);
  const limit = query.limit === undefined || query.limit === '' ? 10 : Number(query.limit);

  if (!Number.isInteger(page) || page < 1) {
    errors.push({ field: 'page', message: 'Parameter page harus berupa angka >= 1' });
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    errors.push({ field: 'limit', message: 'Parameter limit harus berupa angka 1 sampai 50' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 400, 'Parameter query daftar akun tidak valid');
  }

  return {
    search,
    role: rawRole,
    status: rawStatus,
    sortBy,
    sortOrder,
    page,
    limit,
  };
}

/**
 * Validasi payload pembuatan akun baru (POST /admin/accounts).
 */
function validateCreateAccountPayload(body = {}) {
  const errors = [];

  if (!isNonEmptyString(body.name)) {
    errors.push({ field: 'name', message: 'Nama lengkap wajib diisi' });
  } else if (body.name.trim().length < 2 || body.name.trim().length > 120) {
    errors.push({ field: 'name', message: 'Nama lengkap harus 2 sampai 120 karakter' });
  }

  if (!isNonEmptyString(body.email)) {
    errors.push({ field: 'email', message: 'Email wajib diisi' });
  } else if (!EMAIL_REGEX.test(body.email.trim()) || body.email.trim().length > 150) {
    errors.push({ field: 'email', message: 'Format email tidak valid' });
  }

  if (body.username !== undefined && body.username !== null && String(body.username).trim() !== '') {
    if (!USERNAME_REGEX.test(String(body.username).trim())) {
      errors.push({
        field: 'username',
        message: 'Username harus 3-50 karakter dan hanya boleh huruf, angka, titik, underscore, atau strip',
      });
    }
  }

  if (typeof body.password !== 'string' || body.password.length === 0) {
    errors.push({ field: 'password', message: 'Password wajib diisi' });
  } else if (
    body.password.length < 8 ||
    body.password.length > 100 ||
    !PASSWORD_LETTER_REGEX.test(body.password) ||
    !PASSWORD_NUMBER_REGEX.test(body.password)
  ) {
    errors.push({
      field: 'password',
      message: 'Password minimal 8 karakter serta mengandung kombinasi huruf dan angka',
    });
  }

  if (typeof body.confirmPassword !== 'string' || body.confirmPassword.length === 0) {
    errors.push({ field: 'confirmPassword', message: 'Konfirmasi password wajib diisi' });
  } else if (body.password !== body.confirmPassword) {
    errors.push({ field: 'confirmPassword', message: 'Konfirmasi password tidak cocok' });
  }

  const role = typeof body.role === 'string' ? body.role.trim().toUpperCase() : '';
  if (!ALLOWED_ROLES.includes(role)) {
    errors.push({ field: 'role', message: 'Role pengguna harus ADMIN atau STAFF' });
  }

  const status = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
  if (!ALLOWED_STATUSES.includes(status)) {
    errors.push({ field: 'status', message: 'Status akun harus ACTIVE atau INACTIVE' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Data akun tidak valid');
  }

  return {
    name: body.name.trim(),
    email: body.email.trim().toLowerCase(),
    username:
      body.username !== undefined && body.username !== null && String(body.username).trim() !== ''
        ? String(body.username).trim().toLowerCase()
        : null,
    password: body.password,
    role,
    status,
  };
}

/**
 * Validasi payload pembaruan akun (PUT /admin/accounts/:id).
 */
function validateUpdateAccountPayload(body = {}) {
  const errors = [];

  if (
    (body.password !== undefined && body.password !== null && body.password !== '') ||
    (body.passwordHash !== undefined && body.passwordHash !== null && body.passwordHash !== '')
  ) {
    errors.push({
      field: 'password',
      message: 'Password tidak dapat diubah melalui form edit akun',
    });
  }

  if (!isNonEmptyString(body.name)) {
    errors.push({ field: 'name', message: 'Nama lengkap wajib diisi' });
  } else if (body.name.trim().length < 2 || body.name.trim().length > 120) {
    errors.push({ field: 'name', message: 'Nama lengkap harus 2 sampai 120 karakter' });
  }

  if (!isNonEmptyString(body.email)) {
    errors.push({ field: 'email', message: 'Email wajib diisi' });
  } else if (!EMAIL_REGEX.test(body.email.trim()) || body.email.trim().length > 150) {
    errors.push({ field: 'email', message: 'Format email tidak valid' });
  }

  const role = typeof body.role === 'string' ? body.role.trim().toUpperCase() : '';
  if (!ALLOWED_ROLES.includes(role)) {
    errors.push({ field: 'role', message: 'Role pengguna harus ADMIN atau STAFF' });
  }

  const status = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
  if (!ALLOWED_STATUSES.includes(status)) {
    errors.push({ field: 'status', message: 'Status akun harus ACTIVE atau INACTIVE' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Data pembaruan akun tidak valid');
  }

  return {
    name: body.name.trim(),
    email: body.email.trim().toLowerCase(),
    role,
    status,
  };
}

/**
 * Validasi payload perubahan status akun (PATCH /admin/accounts/:id/status).
 */
function validateUpdateStatusPayload(body = {}) {
  const errors = [];
  const status = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';

  if (!ALLOWED_STATUSES.includes(status)) {
    errors.push({ field: 'status', message: 'Status akun harus ACTIVE atau INACTIVE' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Status akun tidak valid');
  }

  return { status };
}

/**
 * Validasi query daftar pelanggan (GET /customers).
 */
function validateListCustomersQuery(query = {}) {
  const errors = [];
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const page = query.page === undefined || query.page === '' ? 1 : Number(query.page);
  const limit = query.limit === undefined || query.limit === '' ? 20 : Number(query.limit);

  if (!Number.isInteger(page) || page < 1) {
    errors.push({ field: 'page', message: 'Parameter page harus berupa angka >= 1' });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    errors.push({ field: 'limit', message: 'Parameter limit harus berupa angka 1 sampai 50' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 400, 'Parameter query daftar pelanggan tidak valid');
  }

  return { search, page, limit };
}

/**
 * Validasi payload buat/ubah pelanggan (POST/PUT /customers).
 */
function validateCustomerPayload(body = {}) {
  const errors = [];

  if (!isNonEmptyString(body.name)) {
    errors.push({ field: 'name', message: 'Nama pelanggan wajib diisi' });
  } else if (body.name.trim().length < 2 || body.name.trim().length > 120) {
    errors.push({ field: 'name', message: 'Nama pelanggan harus 2 sampai 120 karakter' });
  }

  const normalizedPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (!normalizedPhone) {
    errors.push({ field: 'phone', message: 'Nomor telepon wajib diisi' });
  } else if (normalizedPhone.length < 8 || normalizedPhone.length > 30) {
    errors.push({ field: 'phone', message: 'Nomor telepon minimal 8 dan maksimal 30 karakter' });
  }

  const address =
    body.address !== undefined && body.address !== null ? String(body.address).trim() : '';

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Data pelanggan tidak valid');
  }

  return {
    name: body.name.trim(),
    phone: normalizedPhone,
    address,
  };
}

/**
 * Validasi query daftar layanan (GET /services).
 */
function validateListServicesQuery(query = {}) {
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const activeOnly = String(query.activeOnly || '').toLowerCase() === 'true';
  return { search, activeOnly };
}

/**
 * Validasi payload buat/ubah layanan (POST/PUT /services).
 */
function validateServicePayload(body = {}) {
  const errors = [];

  if (!isNonEmptyString(body.name)) {
    errors.push({ field: 'name', message: 'Nama layanan wajib diisi' });
  } else if (body.name.trim().length < 2 || body.name.trim().length > 120) {
    errors.push({ field: 'name', message: 'Nama layanan harus 2 sampai 120 karakter' });
  }

  const unit = typeof body.unit === 'string' ? body.unit.trim().toLowerCase() : '';
  if (!ALLOWED_SERVICE_UNITS.includes(unit)) {
    errors.push({ field: 'unit', message: 'Satuan layanan harus kg atau item' });
  }

  const price = Number(body.price);
  if (!Number.isInteger(price) || price <= 0) {
    errors.push({ field: 'price', message: 'Harga layanan harus berupa bilangan bulat > 0' });
  }

  const durationHours = Number(body.durationHours);
  if (!Number.isInteger(durationHours) || durationHours <= 0) {
    errors.push({ field: 'durationHours', message: 'Durasi estimasi harus berupa bilangan bulat > 0' });
  }

  const active = body.active === undefined ? true : Boolean(body.active);
  if (body.active !== undefined && typeof body.active !== 'boolean') {
    errors.push({ field: 'active', message: 'Status aktif layanan harus berupa boolean' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Data layanan tidak valid');
  }

  return {
    name: body.name.trim(),
    unit,
    price,
    durationHours,
    active,
  };
}

/**
 * Validasi payload status aktif layanan (PATCH /services/:id/status).
 */
function validateServiceStatusPayload(body = {}) {
  if (typeof body.active !== 'boolean') {
    throw buildValidationError(
      [{ field: 'active', message: 'Field active wajib bertipe boolean (true/false)' }],
      422,
      'Status layanan tidak valid'
    );
  }
  return { active: body.active };
}

/**
 * Validasi query daftar transaksi (GET /transactions).
 */
function validateListTransactionsQuery(query = {}) {
  const errors = [];
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const status = typeof query.status === 'string' && query.status.trim() ? query.status.trim() : 'Semua';
  const paymentStatus =
    typeof query.paymentStatus === 'string' && query.paymentStatus.trim()
      ? query.paymentStatus.trim()
      : 'Semua';

  if (status !== 'Semua' && !ALLOWED_TX_STATUSES.includes(status)) {
    errors.push({ field: 'status', message: 'Filter status cucian tidak valid' });
  }

  if (paymentStatus !== 'Semua' && !ALLOWED_PAYMENT_STATUSES.includes(paymentStatus)) {
    errors.push({ field: 'paymentStatus', message: 'Filter status pembayaran tidak valid' });
  }

  const page = query.page === undefined || query.page === '' ? 1 : Number(query.page);
  const limit = query.limit === undefined || query.limit === '' ? 20 : Number(query.limit);

  if (!Number.isInteger(page) || page < 1) {
    errors.push({ field: 'page', message: 'Parameter page harus berupa angka >= 1' });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    errors.push({ field: 'limit', message: 'Parameter limit harus berupa angka 1 sampai 50' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 400, 'Parameter query daftar transaksi tidak valid');
  }

  return { search, status, paymentStatus, page, limit };
}

/**
 * Validasi payload pembuatan transaksi baru (POST /transactions).
 */
function validateCreateTransactionPayload(body = {}) {
  const errors = [];

  const customerId = Number(body.customerId);
  if (!Number.isInteger(customerId) || customerId <= 0) {
    errors.push({ field: 'customerId', message: 'Pelanggan wajib dipilih' });
  }

  const serviceId = Number(body.serviceId);
  if (!Number.isInteger(serviceId) || serviceId <= 0) {
    errors.push({ field: 'serviceId', message: 'Layanan wajib dipilih' });
  }

  const quantity = Number(body.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    errors.push({ field: 'quantity', message: 'Kuantitas/berat cucian harus lebih dari 0' });
  }

  const paymentStatus =
    body.paymentStatus === undefined || body.paymentStatus === ''
      ? 'Belum Bayar'
      : String(body.paymentStatus).trim();
  if (!ALLOWED_PAYMENT_STATUSES.includes(paymentStatus)) {
    errors.push({ field: 'paymentStatus', message: 'Status pembayaran harus Belum Bayar, DP, atau Lunas' });
  }

  const paymentMethod =
    body.paymentMethod === undefined || body.paymentMethod === ''
      ? 'Tunai'
      : String(body.paymentMethod).trim();
  if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
    errors.push({ field: 'paymentMethod', message: 'Metode pembayaran harus Tunai, Transfer, atau QRIS' });
  }

  const note =
    body.note !== undefined && body.note !== null && String(body.note).trim() !== ''
      ? String(body.note).trim().slice(0, 255)
      : 'Cucian diterima';

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Data transaksi tidak valid');
  }

  return {
    customerId,
    serviceId,
    quantity: Math.round(quantity * 100) / 100,
    paymentStatus,
    paymentMethod,
    note,
  };
}

/**
 * Validasi payload pembaruan status cucian (PATCH /transactions/:id/status).
 */
function validateUpdateTransactionStatusPayload(body = {}) {
  const errors = [];
  const status = typeof body.status === 'string' ? body.status.trim() : '';

  if (!ALLOWED_TX_STATUSES.includes(status)) {
    errors.push({ field: 'status', message: 'Status cucian tidak valid' });
  }

  const note =
    body.note !== undefined && body.note !== null && String(body.note).trim() !== ''
      ? String(body.note).trim().slice(0, 255)
      : `Status diperbarui menjadi ${status}`;

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Pembaruan status cucian tidak valid');
  }

  return { status, note };
}

/**
 * Validasi payload pembaruan pembayaran (PATCH /transactions/:id/payment).
 */
function validateUpdatePaymentPayload(body = {}) {
  const errors = [];
  const paymentStatus = typeof body.paymentStatus === 'string' ? body.paymentStatus.trim() : '';
  const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod.trim() : '';

  if (!ALLOWED_PAYMENT_STATUSES.includes(paymentStatus)) {
    errors.push({ field: 'paymentStatus', message: 'Status pembayaran harus Belum Bayar, DP, atau Lunas' });
  }
  if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
    errors.push({ field: 'paymentMethod', message: 'Metode pembayaran harus Tunai, Transfer, atau QRIS' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Data pembayaran tidak valid');
  }

  return { paymentStatus, paymentMethod };
}

/**
 * Validasi query rentang tanggal laporan (GET /reports/transactions & /export).
 */
function validateReportDateRangeQuery(query = {}) {
  const errors = [];
  const startDate =
    typeof query.startDate === 'string' && query.startDate.trim() ? query.startDate.trim() : null;
  const endDate =
    typeof query.endDate === 'string' && query.endDate.trim() ? query.endDate.trim() : null;

  if (startDate && !DATE_YYYY_MM_DD_REGEX.test(startDate)) {
    errors.push({ field: 'startDate', message: 'Format startDate harus YYYY-MM-DD' });
  }
  if (endDate && !DATE_YYYY_MM_DD_REGEX.test(endDate)) {
    errors.push({ field: 'endDate', message: 'Format endDate harus YYYY-MM-DD' });
  }
  if (startDate && endDate && startDate > endDate) {
    errors.push({
      field: 'startDate',
      message: 'startDate tidak boleh lebih besar dari endDate',
    });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 400, 'Parameter tanggal laporan tidak valid');
  }

  return { startDate, endDate };
}

/**
 * Validasi payload pembaruan pengaturan outlet (PUT /settings/store).
 */
function validateStoreSettingsPayload(body = {}) {
  const errors = [];

  if (!isNonEmptyString(body.outletName)) {
    errors.push({ field: 'outletName', message: 'Nama outlet wajib diisi' });
  }
  if (!isNonEmptyString(body.outletTagline)) {
    errors.push({ field: 'outletTagline', message: 'Tagline outlet wajib diisi' });
  }
  if (!isNonEmptyString(body.branchLabel)) {
    errors.push({ field: 'branchLabel', message: 'Label cabang wajib diisi' });
  }
  if (!isNonEmptyString(body.outletAddress)) {
    errors.push({ field: 'outletAddress', message: 'Alamat outlet wajib diisi' });
  }
  if (!isNonEmptyString(body.outletPhone)) {
    errors.push({ field: 'outletPhone', message: 'Nomor telepon outlet wajib diisi' });
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Data pengaturan outlet tidak valid');
  }

  return {
    outletName: body.outletName.trim(),
    outletTagline: body.outletTagline.trim(),
    branchLabel: body.branchLabel.trim(),
    outletAddress: body.outletAddress.trim(),
    outletPhone: body.outletPhone.trim(),
    outletNib:
      body.outletNib !== undefined && body.outletNib !== null ? String(body.outletNib).trim() : '',
    defaultNoteFooter:
      body.defaultNoteFooter !== undefined && body.defaultNoteFooter !== null
        ? String(body.defaultNoteFooter).trim()
        : '',
  };
}

/**
 * Validasi payload kirim notifikasi WhatsApp manual (POST /notifications/whatsapp).
 */
function validateSendWhatsAppPayload(body = {}) {
  const errors = [];
  const hasTransactionId = body.transactionId !== undefined && body.transactionId !== null && body.transactionId !== '';

  let transactionId = null;
  if (hasTransactionId) {
    transactionId = Number(body.transactionId);
    if (!Number.isInteger(transactionId) || transactionId <= 0) {
      errors.push({ field: 'transactionId', message: 'transactionId harus berupa angka bulat positif' });
    }
  } else {
    if (!isNonEmptyString(body.target) || body.target.trim().length < 8) {
      errors.push({ field: 'target', message: 'Nomor WhatsApp tujuan wajib diisi (minimal 8 digit)' });
    }
    if (!isNonEmptyString(body.message)) {
      errors.push({ field: 'message', message: 'Isi pesan WhatsApp wajib diisi' });
    }
  }

  if (errors.length > 0) {
    throw buildValidationError(errors, 422, 'Data pengiriman WhatsApp tidak valid');
  }

  return {
    transactionId,
    target: typeof body.target === 'string' ? body.target.trim() : '',
    message: typeof body.message === 'string' ? body.message.trim() : '',
  };
}

module.exports = {
  ALLOWED_ROLES,
  ALLOWED_STATUSES,
  ALLOWED_SERVICE_UNITS,
  ALLOWED_TX_STATUSES,
  ALLOWED_PAYMENT_STATUSES,
  ALLOWED_PAYMENT_METHODS,
  parsePositiveId,
  validateLoginPayload,
  validateListAccountsQuery,
  validateCreateAccountPayload,
  validateUpdateAccountPayload,
  validateUpdateStatusPayload,
  validateListCustomersQuery,
  validateCustomerPayload,
  validateListServicesQuery,
  validateServicePayload,
  validateServiceStatusPayload,
  validateListTransactionsQuery,
  validateCreateTransactionPayload,
  validateUpdateTransactionStatusPayload,
  validateUpdatePaymentPayload,
  validateReportDateRangeQuery,
  validateStoreSettingsPayload,
  validateSendWhatsAppPayload,
};
