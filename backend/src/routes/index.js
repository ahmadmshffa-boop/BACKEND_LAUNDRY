const express = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const accountRoutes = require('./accountRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const customerRoutes = require('./customerRoutes');
const serviceRoutes = require('./serviceRoutes');
const transactionRoutes = require('./transactionRoutes');
const trackingRoutes = require('./trackingRoutes');
const reportRoutes = require('./reportRoutes');
const settingRoutes = require('./settingRoutes');
const notificationRoutes = require('./notificationRoutes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/admin/accounts', accountRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/customers', customerRoutes);
router.use('/services', serviceRoutes);
router.use('/transactions', transactionRoutes);
router.use('/tracking', trackingRoutes);
router.use('/reports', reportRoutes);
router.use('/settings', settingRoutes);
router.use('/notifications', notificationRoutes);

module.exports = router;
