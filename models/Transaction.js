const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    enum: ['deposit', 'withdrawal', 'bet', 'win', 'refund', 'bonus'],
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'completed', 'failed'],
    default: 'pending'
  },
  // For deposits
  depositMethod: {
    type: String,
    enum: ['bank', 'upi', 'qr'],
  },
  utrNumber: { type: String }, // UTR/transaction ID user provides

  // For withdrawals
  withdrawMethod: {
    type: String,
    enum: ['bank', 'upi'],
  },
  bankDetails: {
    accountHolder: String,
    accountNumber: String,
    ifscCode:      String,
    bankName:      String
  },
  upiId: { type: String },

  // Admin actions
  approvedBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  approvedAt:  { type: Date },
  rejectedAt:  { type: Date },
  rejectReason:{ type: String },
  adminNote:   { type: String },

  // Balance tracking
  balanceBefore: { type: Number },
  balanceAfter:  { type: Number },

  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Transaction', transactionSchema);
