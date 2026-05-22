const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getBalance, getPaymentSettings,
  requestDeposit, sendWithdrawOTP,
  requestWithdrawal, getTransactions
} = require('../controllers/walletController');

router.get('/balance',           protect, getBalance);
router.get('/payment-settings',  protect, getPaymentSettings);
router.post('/deposit',          protect, requestDeposit);
router.post('/withdraw/send-otp',protect, sendWithdrawOTP);
router.post('/withdraw',         protect, requestWithdrawal);
router.get('/transactions',      protect, getTransactions);

module.exports = router;
