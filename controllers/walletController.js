const User = require('../models/User');
const Transaction = require('../models/Transaction');
const PaymentSettings = require('../models/PaymentSettings');

// ── GET BALANCE
const getBalance = async (req, res) => {
  try {
    res.json({
      success: true,
      balance: req.user.balance,
      totalDeposited: req.user.totalDeposited,
      totalWithdrawn: req.user.totalWithdrawn
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get balance' });
  }
};

// ── GET PAYMENT SETTINGS (for frontend deposit page)
const getPaymentSettings = async (req, res) => {
  try {
    let settings = await PaymentSettings.findOne();
    if (!settings) {
      settings = await PaymentSettings.create({});
    }
    // Don't expose sensitive info
    res.json({
      success: true,
      settings: {
        upiId:         settings.upiId,
        upiName:       settings.upiName,
        bankName:      settings.bankName,
        accountName:   settings.accountName,
        accountNumber: settings.accountNumber,
        ifscCode:      settings.ifscCode,
        accountType:   settings.accountType,
        qrImageBase64: settings.qrImageBase64,
        minDeposit:    settings.minDeposit,
        minWithdrawal: settings.minWithdrawal,
        depositEnabled:    settings.depositEnabled,
        withdrawalEnabled: settings.withdrawalEnabled
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get payment settings' });
  }
};

// ── REQUEST DEPOSIT
const requestDeposit = async (req, res) => {
  try {
    const { amount, method, utrNumber } = req.body;

    if (!amount || !method || !utrNumber)
      return res.status(400).json({ success: false, message: 'Amount, method and UTR number are required' });

    const settings = await PaymentSettings.findOne();
    const minDeposit = settings?.minDeposit || 100;

    if (amount < minDeposit)
      return res.status(400).json({ success: false, message: `Minimum deposit is ₹${minDeposit}` });
    // No maximum limit on deposits

    if (!['bank', 'upi', 'qr'].includes(method))
      return res.status(400).json({ success: false, message: 'Invalid deposit method' });

    // Check for duplicate UTR
    const duplicate = await Transaction.findOne({ utrNumber, type: 'deposit' });
    if (duplicate)
      return res.status(400).json({ success: false, message: 'This UTR number has already been submitted' });

    const transaction = await Transaction.create({
      user:          req.user._id,
      type:          'deposit',
      amount,
      status:        'pending',
      depositMethod: method,
      utrNumber,
      balanceBefore: req.user.balance
    });

    res.status(201).json({
      success: true,
      message: '✅ Deposit request submitted! Admin will verify and credit your balance within 30 minutes.',
      transactionId: transaction._id
    });
  } catch (err) {
    console.error('Deposit error:', err);
    res.status(500).json({ success: false, message: 'Deposit request failed' });
  }
};

// ── SEND WITHDRAWAL OTP
const sendWithdrawOTP = async (req, res) => {
  try {
    const user = req.user;
    const otp = process.env.OTP_MOCK === 'true'
      ? '123456'
      : Math.floor(100000 + Math.random() * 900000).toString();

    const expiry = new Date(Date.now() + 10 * 60 * 1000);
    user.otp = { code: otp, expiry, purpose: 'withdrawal' };
    await user.save();

    console.log(`📱 Withdrawal OTP for ${user.phone}: ${otp}`);

    res.json({
      success: true,
      message: `OTP sent to ${user.phone}. ${process.env.OTP_MOCK === 'true' ? 'MOCK OTP: 123456' : ''}`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to send OTP' });
  }
};

// ── REQUEST WITHDRAWAL
const requestWithdrawal = async (req, res) => {
  try {
    const { amount, method, otp, bankDetails, upiId } = req.body;

    if (!amount || !method || !otp)
      return res.status(400).json({ success: false, message: 'Amount, method and OTP are required' });

    // Verify OTP
    const user = await User.findById(req.user._id).select('+otp');
    if (!user.otp?.code || user.otp.purpose !== 'withdrawal')
      return res.status(400).json({ success: false, message: 'Please request withdrawal OTP first' });

    if (new Date() > user.otp.expiry)
      return res.status(400).json({ success: false, message: 'OTP expired. Please request a new one.' });

    if (user.otp.code !== otp)
      return res.status(400).json({ success: false, message: 'Invalid OTP' });

    const settings = await PaymentSettings.findOne();
    const minWithdrawal = settings?.minWithdrawal || 500;

    if (amount < minWithdrawal)
      return res.status(400).json({ success: false, message: `Minimum withdrawal is ₹${minWithdrawal}` });

    if (user.balance < amount)
      return res.status(400).json({ success: false, message: 'Insufficient balance' });

    if (!['bank', 'upi'].includes(method))
      return res.status(400).json({ success: false, message: 'Invalid withdrawal method' });

    if (method === 'bank' && (!bankDetails?.accountNumber || !bankDetails?.ifscCode))
      return res.status(400).json({ success: false, message: 'Bank details are required' });

    if (method === 'upi' && !upiId)
      return res.status(400).json({ success: false, message: 'UPI ID is required' });

    // Deduct balance immediately (hold)
    user.balance -= amount;
    user.otp = undefined;
    await user.save();

    const transaction = await Transaction.create({
      user:           user._id,
      type:           'withdrawal',
      amount,
      status:         'pending',
      withdrawMethod: method,
      bankDetails:    method === 'bank' ? bankDetails : undefined,
      upiId:          method === 'upi' ? upiId : undefined,
      balanceBefore:  user.balance + amount,
      balanceAfter:   user.balance
    });

    res.status(201).json({
      success: true,
      message: '✅ Withdrawal request submitted! Will be processed within 24 hours.',
      transactionId: transaction._id,
      newBalance: user.balance
    });
  } catch (err) {
    console.error('Withdrawal error:', err);
    res.status(500).json({ success: false, message: 'Withdrawal request failed' });
  }
};

// ── TRANSACTION HISTORY
const getTransactions = async (req, res) => {
  try {
    const page  = parseInt(req.query.page)  || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip  = (page - 1) * limit;

    const transactions = await Transaction.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Transaction.countDocuments({ user: req.user._id });

    res.json({
      success: true,
      transactions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get transactions' });
  }
};

module.exports = { getBalance, getPaymentSettings, requestDeposit, sendWithdrawOTP, requestWithdrawal, getTransactions };
