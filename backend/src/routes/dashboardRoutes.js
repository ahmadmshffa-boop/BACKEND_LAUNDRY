const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(authMiddleware, requireRole('ADMIN', 'STAFF'));
router.get('/summary', dashboardController.getSummary);

module.exports = router;
