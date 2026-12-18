const express = require('express');
const notificationController = require('../controllers/notificationController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(authMiddleware, requireRole('ADMIN', 'STAFF'));
router.post('/whatsapp', notificationController.sendWhatsAppNotification);

module.exports = router;
