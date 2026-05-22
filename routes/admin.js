const express = require('express');
const router = express.Router();
const { adminProtect } = require('../middleware/authMiddleware');
const {
  getDashboard,
  getDeposits, approveDeposit, rejectDeposit,
  getWithdrawals, approveWithdrawal, rejectWithdrawal,
  getUsers, toggleBan, adjustBalance,
  updatePaymentSettings, getPaymentSettings
} = require('../controllers/adminController');

// Dashboard
router.get('/dashboard', adminProtect, getDashboard);

// Deposits
router.get('/deposits',          adminProtect, getDeposits);
router.post('/deposits/approve', adminProtect, approveDeposit);
router.post('/deposits/reject',  adminProtect, rejectDeposit);

// Withdrawals
router.get('/withdrawals',          adminProtect, getWithdrawals);
router.post('/withdrawals/approve', adminProtect, approveWithdrawal);
router.post('/withdrawals/reject',  adminProtect, rejectWithdrawal);

// Users
router.get('/users',                    adminProtect, getUsers);
router.put('/users/:userId/toggle-ban', adminProtect, toggleBan);
router.post('/users/adjust-balance',    adminProtect, adjustBalance);

// Payment Settings
router.get('/payment-settings',  adminProtect, getPaymentSettings);
router.put('/payment-settings',  adminProtect, updatePaymentSettings);

module.exports = router;
