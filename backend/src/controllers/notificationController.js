const whatsappService = require('../services/whatsappService');
const transactionService = require('../services/transactionService');
const AppError = require('../utils/AppError');
const { validateSendWhatsAppPayload } = require('../middleware/validate');
const { sendSuccess } = require('../utils/response');

async function sendWhatsAppNotification(req, res, next) {
  try {
    const payload = validateSendWhatsAppPayload(req.body);

    let result;
    if (payload.transactionId) {
      const transaction = await transactionService.getTransactionDetail(payload.transactionId);
      result = await whatsappService.notifyTransactionStatusUpdated(transaction, payload.message);
    } else {
      result = await whatsappService.sendWhatsAppMessage({
        target: payload.target,
        message: payload.message,
      });
    }

    if (!result.sent) {
      throw new AppError(
        502,
        `Gagal mengirim pesan WhatsApp (${result.reason || 'PROVIDER_ERROR'})`,
        'WHATSAPP_SEND_FAILED',
        null,
        { providerResult: result }
      );
    }

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Pesan WhatsApp berhasil dikirim melalui Fonnte',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  sendWhatsAppNotification,
};
