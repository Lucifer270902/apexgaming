const mongoose = require('mongoose');

// Admin can update these anytime from admin panel
const paymentSettingsSchema = new mongoose.Schema({
  upiId:         { type: String, default: '' },
  upiName:       { type: String, default: '' },
  bankName:      { type: String, default: '' },
  accountName:   { type: String, default: '' },
  accountNumber: { type: String, default: '' },
  ifscCode:      { type: String, default: '' },
  accountType:   { type: String, default: 'Current Account' },
  qrImageBase64: { type: String, default: '' }, // base64 QR image
  minDeposit:    { type: Number, default: 500 },
  minWithdrawal: { type: Number, default: 500 },
  depositEnabled:    { type: Boolean, default: true },
  withdrawalEnabled: { type: Boolean, default: true },
  updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('PaymentSettings', paymentSettingsSchema);
