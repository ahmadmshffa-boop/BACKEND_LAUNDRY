const AppError = require('../utils/AppError');
const db = require('../config/db');
const customerRepository = require('../repositories/customerRepository');

async function listCustomers(filters) {
  return customerRepository.findCustomers(filters);
}

async function getCustomerDetail(id) {
  const customer = await customerRepository.findById(id);
  if (!customer) {
    throw new AppError(404, 'Pelanggan tidak ditemukan', 'CUSTOMER_NOT_FOUND');
  }

  const transactions = await customerRepository.findTransactionsByCustomerId(id);
  return {
    ...customer,
    transactions,
  };
}

async function createCustomer(payload) {
  return customerRepository.createCustomer(payload);
}

async function updateCustomer(id, payload) {
  const existing = await customerRepository.findById(id);
  if (!existing) {
    throw new AppError(404, 'Pelanggan tidak ditemukan', 'CUSTOMER_NOT_FOUND');
  }
  return customerRepository.updateCustomerById(id, payload);
}

async function deleteCustomer(id) {
  return db.withTransaction(async (connection) => {
    const existing = await customerRepository.findById(id, connection);
    if (!existing) {
      throw new AppError(404, 'Pelanggan tidak ditemukan', 'CUSTOMER_NOT_FOUND');
    }

    const transactionCount = await customerRepository.countTransactionsByCustomerId(id, connection);
    if (transactionCount > 0) {
      throw new AppError(
        409,
        'Untuk menjaga konsistensi riwayat nota cucian, pelanggan dengan transaksi aktif tidak dapat dihapus.',
        'CUSTOMER_HAS_TRANSACTIONS',
        null,
        { transactionCount }
      );
    }

    await customerRepository.deleteCustomerById(id, connection);
    return existing;
  });
}

module.exports = {
  listCustomers,
  getCustomerDetail,
  createCustomer,
  updateCustomer,
  deleteCustomer,
};
