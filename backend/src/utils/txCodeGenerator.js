/**
 * Menghasilkan prefix kode nota untuk tanggal tertentu (format: LDR-YYYYMMDD-).
 */
function buildTxDatePrefix(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `LDR-${year}${month}${day}-`;
}

/**
 * Menghitung kode transaksi berikutnya dari kode terakhir hari yang sama.
 */
function generateNextTxCode(latestCodeOnDate, date = new Date()) {
  const prefix = buildTxDatePrefix(date);
  if (!latestCodeOnDate) {
    return `${prefix}001`;
  }

  const parts = String(latestCodeOnDate).split('-');
  const lastSeq = Number.parseInt(parts[parts.length - 1], 10);
  const nextSeq = Number.isInteger(lastSeq) && lastSeq >= 0 ? lastSeq + 1 : 1;
  return `${prefix}${String(nextSeq).padStart(3, '0')}`;
}

module.exports = {
  buildTxDatePrefix,
  generateNextTxCode,
};
