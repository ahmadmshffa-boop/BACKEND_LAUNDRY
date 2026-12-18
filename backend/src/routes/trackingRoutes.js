const express = require('express');
const trackingController = require('../controllers/trackingController');

const router = express.Router();

// Endpoint publik tanpa autentikasi untuk pelanggan melacak status cucian
router.get('/:code', trackingController.getTrackingByCode);

module.exports = router;
