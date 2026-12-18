function escapeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  const needsFormulaPrefix = /^[=+\-@]/.test(raw);
  const safeValue = needsFormulaPrefix ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

/**
 * Menghasilkan string CSV dengan UTF-8 BOM untuk laporan transaksi Teteth Laundry.
 */
function exportTransactionsToCsv(transactions = []) {
  const headers = [
    'Kode Nota',
    'Tanggal Masuk',
    'Pelanggan',
    'Layanan',
    'Kuantitas',
    'Satuan',
    'Total (Rp)',
    'Status Cucian',
    'Status Pembayaran',
    'Metode Pembayaran',
  ];

  const rows = transactions.map((tx) =>
    [
      tx.code,
      tx.createdAt,
      tx.customerName,
      tx.serviceName,
      tx.quantity,
      tx.unit,
      tx.total,
      tx.status,
      tx.paymentStatus,
      tx.paymentMethod,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csvBody = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  return `\uFEFF${csvBody}`;
}

module.exports = {
  exportTransactionsToCsv,
};
