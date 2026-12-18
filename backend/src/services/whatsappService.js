const { getEnv } = require('../config/env');

const FONNTE_TIMEOUT_MS = 8000;

function formatRupiah(amount) {
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`;
}

/**
 * Menormalkan nomor telepon Indonesia ke format 628xxx untuk Fonnte.
 */
function normalizePhoneNumber(rawPhone) {
  const digits = String(rawPhone || '').replace(/[^\d+]/g, '');
  if (!digits) {
    return '';
  }
  if (digits.startsWith('+')) {
    return digits.slice(1);
  }
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

/**
 * Mengirim pesan WhatsApp melalui REST API Fonnte.
 * Tidak melempar error ke caller jika pengiriman gagal agar transaksi utama tetap aman.
 */
async function sendWhatsAppMessage({ target, message }) {
  const { fonnte } = getEnv();
  const normalizedTarget = normalizePhoneNumber(target);

  if (process.env.NODE_ENV === 'test' && process.env.ENABLE_FONNTE_TEST !== 'true') {
    return { sent: false, skipped: true, reason: 'TEST_MODE_SKIPPED' };
  }

  if (!fonnte.enabled) {
    return { sent: false, skipped: true, reason: 'FONNTE_DISABLED' };
  }

  if (!fonnte.token) {
    return { sent: false, skipped: true, reason: 'FONNTE_TOKEN_NOT_CONFIGURED' };
  }

  if (!normalizedTarget || !message) {
    return { sent: false, skipped: true, reason: 'INVALID_TARGET_OR_MESSAGE' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FONNTE_TIMEOUT_MS);

  try {
    const response = await fetch(fonnte.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: fonnte.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        target: normalizedTarget,
        message,
        countryCode: '62',
      }),
      signal: controller.signal,
    });

    let result = null;
    try {
      result = await response.json();
    } catch (_) {
      result = null;
    }

    if (!response.ok || (result && result.status === false)) {
      return {
        sent: false,
        skipped: false,
        statusCode: response.status,
        reason: result?.reason || result?.detail || `HTTP_${response.status}`,
      };
    }

    return {
      sent: true,
      skipped: false,
      target: normalizedTarget,
      providerResponse: result,
    };
  } catch (err) {
    return {
      sent: false,
      skipped: false,
      reason: err.name === 'AbortError' ? 'FONNTE_TIMEOUT' : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Mengirim notifikasi WhatsApp otomatis saat transaksi baru dibuat.
 */
async function notifyTransactionCreated(transaction) {
  if (!transaction?.customer?.phone) {
    return { sent: false, skipped: true, reason: 'NO_CUSTOMER_PHONE' };
  }

  const message = [
    `*TETETH LAUNDRY — NOTA TRANSAKSI*`,
    `Halo *${transaction.customer.name}*, cucian Anda telah kami terima.`,
    ``,
    `Kode Nota: *${transaction.code}*`,
    `Layanan: ${transaction.service?.name || '-'} (${transaction.quantity} ${transaction.service?.unit || ''})`,
    `Total: *${formatRupiah(transaction.total)}*`,
    `Pembayaran: ${transaction.paymentStatus} (${transaction.paymentMethod})`,
    `Status: *${transaction.status}*`,
    ``,
    `Simpan kode nota ini untuk melacak status cucian Anda. Terima kasih!`,
  ].join('\n');

  return sendWhatsAppMessage({
    target: transaction.customer.phone,
    message,
  });
}

/**
 * Mengirim notifikasi WhatsApp otomatis saat status cucian diperbarui.
 */
async function notifyTransactionStatusUpdated(transaction, note = '') {
  if (!transaction?.customer?.phone) {
    return { sent: false, skipped: true, reason: 'NO_CUSTOMER_PHONE' };
  }

  const extraLine =
    transaction.status === 'Siap Diambil'
      ? 'Cucian Anda sudah selesai dan siap diambil di outlet.'
      : note || `Status cucian saat ini: ${transaction.status}`;

  const message = [
    `*TETETH LAUNDRY — UPDATE STATUS CUCIAN*`,
    `Halo *${transaction.customer.name}*,`,
    `Kode Nota: *${transaction.code}*`,
    `Status Terbaru: *${transaction.status}*`,
    `Keterangan: ${extraLine}`,
    ``,
    `Terima kasih telah menggunakan layanan Teteth Laundry.`,
  ].join('\n');

  return sendWhatsAppMessage({
    target: transaction.customer.phone,
    message,
  });
}

module.exports = {
  normalizePhoneNumber,
  sendWhatsAppMessage,
  notifyTransactionCreated,
  notifyTransactionStatusUpdated,
};
