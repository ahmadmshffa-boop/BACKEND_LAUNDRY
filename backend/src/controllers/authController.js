const authService = require('../services/authService');
const { validateLoginPayload } = require('../middleware/validate');
const { sendSuccess } = require('../utils/response');

async function login(req, res, next) {
  try {
    const credentials = validateLoginPayload(req.body);
    const result = await authService.login(credentials);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Login berhasil',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function getMe(req, res, next) {
  try {
    const user = await authService.getProfile(req.user.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Data profil pengguna berhasil dimuat',
      data: user,
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(_req, res, next) {
  try {
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Berhasil keluar dari sesi aplikasi',
      data: null,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  getMe,
  logout,
};
