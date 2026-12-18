const express = require('express');
const serviceController = require('../controllers/serviceController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(authMiddleware);

router.get('/', requireRole('ADMIN', 'STAFF'), serviceController.listServices);
router.post('/', requireRole('ADMIN'), serviceController.createService);
router.put('/:id', requireRole('ADMIN'), serviceController.updateService);
router.patch('/:id/status', requireRole('ADMIN'), serviceController.updateServiceStatus);
router.delete('/:id', requireRole('ADMIN'), serviceController.deleteService);

module.exports = router;
