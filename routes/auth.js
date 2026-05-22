const express = require('express');
const router = express.Router();
const {
  register, verifyOTP, resendOTP,
  login, forgotPassword, resetPassword, adminLogin
} = require('../controllers/authController');

// User auth
router.post('/register',        register);
router.post('/verify-otp',      verifyOTP);
router.post('/resend-otp',      resendOTP);
router.post('/login',           login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password',  resetPassword);

// Admin auth
router.post('/admin/login',     adminLogin);

module.exports = router;
