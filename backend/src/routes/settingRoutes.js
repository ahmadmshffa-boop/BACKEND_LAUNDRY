const express = require('express');
const settingController = require('../controllers/settingController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(authMiddleware);

router.get('/store', requireRole('ADMIN', 'STAFF'), settingController.getStoreSettings);
router.put('/store', requireRole('ADMIN'), settingController.updateStoreSettings);

module.exports = router;
