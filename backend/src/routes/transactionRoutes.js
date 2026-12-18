const express = require('express');
const transactionController = require('../controllers/transactionController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(authMiddleware, requireRole('ADMIN', 'STAFF'));

router.get('/', transactionController.listTransactions);
router.get('/:id', transactionController.getTransactionDetail);
router.post('/', transactionController.createTransaction);
router.patch('/:id/status', transactionController.updateTransactionStatus);
router.patch('/:id/payment', transactionController.updateTransactionPayment);

module.exports = router;
