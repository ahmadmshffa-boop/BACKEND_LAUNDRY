const express = require('express');
const accountController = require('../controllers/accountController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

// Seluruh endpoint Kelola Akun wajib terautentikasi dan hanya boleh diakses ADMIN
router.use(authMiddleware, requireRole('ADMIN'));

router.get('/', accountController.listAccounts);
router.post('/', accountController.createAccount);
router.get('/:id', accountController.getAccountDetail);
router.put('/:id', accountController.updateAccount);
router.patch('/:id/status', accountController.updateAccountStatus);

module.exports = router;
