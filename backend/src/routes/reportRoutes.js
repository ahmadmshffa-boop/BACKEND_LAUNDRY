const express = require('express');
const reportController = require('../controllers/reportController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

// Seluruh endpoint laporan keuangan hanya boleh diakses ADMIN
router.use(authMiddleware, requireRole('ADMIN'));

router.get('/transactions', reportController.getTransactionsReport);
router.get('/transactions/export', reportController.exportTransactionsReportCsv);

module.exports = router;
