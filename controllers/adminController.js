const User = require('../models/User');
const Transaction = require('../models/Transaction');
const PaymentSettings = require('../models/PaymentSettings');

// ── DASHBOARD STATS
const getDashboard = async (req, res) => {
  try {
    const totalUsers       = await User.countDocuments();
    const activeUsers      = await User.countDocuments({ isActive: true, isBanned: false });
    const pendingDeposits  = await Transaction.countDocuments({ type: 'deposit',    status: 'pending' });
    const pendingWithdraws = await Transaction.countDocuments({ type: 'withdrawal', status: 'pending' });

    const totalDepositAmt = await Transaction.aggregate([
      { $match: { type: 'deposit', status: 'approved' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);
    const totalWithdrawAmt = await Transaction.aggregate([
      { $match: { type: 'withdrawal', status: 'approved' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);

    // Today's deposits
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const todayDepositAmt = await Transaction.aggregate([
      { $match: { type: 'deposit', status: 'approved', approvedAt: { $gte: todayStart, $lte: todayEnd } } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);
    const todayDepositCount = await Transaction.countDocuments({
      type: 'deposit', status: 'approved',
      approvedAt: { $gte: todayStart, $lte: todayEnd }
    });
    const todayWithdrawAmt = await Transaction.aggregate([
      { $match: { type: 'withdrawal', status: 'approved', approvedAt: { $gte: todayStart, $lte: todayEnd } } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);
    const todayNewUsers = await User.countDocuments({
      createdAt: { $gte: todayStart, $lte: todayEnd }
    });

    // Recent 5 transactions
    const recentTransactions = await Transaction.find()
      .populate('user', 'email phone')
      .sort({ createdAt: -1 })
      .limit(5);

    res.json({
      success: true,
      stats: {
        totalUsers,
        activeUsers,
        pendingDeposits,
        pendingWithdraws,
        totalDeposited:  totalDepositAmt[0]?.total  || 0,
        totalWithdrawn:  totalWithdrawAmt[0]?.total || 0,
        todayDeposited:  todayDepositAmt[0]?.total  || 0,
        todayDepositCount,
        todayWithdrawn:  todayWithdrawAmt[0]?.total || 0,
        todayNewUsers
      },
      recentTransactions
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get dashboard' });
  }
};

// ── GET ALL DEPOSIT REQUESTS
const getDeposits = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = { type: 'deposit' };
    if (status) filter.status = status;

    const deposits = await Transaction.find(filter)
      .populate('user', 'email phone balance')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Transaction.countDocuments(filter);

    res.json({ success: true, deposits, total, page: parseInt(page) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get deposits' });
  }
};

// ── APPROVE DEPOSIT
const approveDeposit = async (req, res) => {
  try {
    const { transactionId, adminNote } = req.body;

    const transaction = await Transaction.findById(transactionId).populate('user');
    if (!transaction)
      return res.status(404).json({ success: false, message: 'Transaction not found' });

    if (transaction.type !== 'deposit')
      return res.status(400).json({ success: false, message: 'Not a deposit transaction' });

    if (transaction.status !== 'pending')
      return res.status(400).json({ success: false, message: `Transaction already ${transaction.status}` });

    // Credit user balance
    const user = await User.findById(transaction.user._id);
    const balanceBefore = user.balance;
    user.balance        += transaction.amount;
    user.totalDeposited += transaction.amount;
    await user.save();

    // Update transaction
    transaction.status       = 'approved';
    transaction.approvedBy   = req.admin._id;
    transaction.approvedAt   = new Date();
    transaction.balanceBefore= balanceBefore;
    transaction.balanceAfter = user.balance;
    transaction.adminNote    = adminNote || '';
    await transaction.save();

    res.json({
      success: true,
      message: `✅ Deposit of ₹${transaction.amount} approved. User balance: ₹${user.balance}`,
      newBalance: user.balance
    });
  } catch (err) {
    console.error('Approve deposit error:', err);
    res.status(500).json({ success: false, message: 'Failed to approve deposit' });
  }
};

// ── REJECT DEPOSIT
const rejectDeposit = async (req, res) => {
  try {
    const { transactionId, rejectReason } = req.body;

    const transaction = await Transaction.findById(transactionId);
    if (!transaction || transaction.type !== 'deposit')
      return res.status(404).json({ success: false, message: 'Deposit not found' });

    if (transaction.status !== 'pending')
      return res.status(400).json({ success: false, message: `Transaction already ${transaction.status}` });

    transaction.status      = 'rejected';
    transaction.rejectedAt  = new Date();
    transaction.rejectReason= rejectReason || 'Invalid UTR / payment not received';
    await transaction.save();

    res.json({ success: true, message: '❌ Deposit rejected.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to reject deposit' });
  }
};

// ── GET ALL WITHDRAWAL REQUESTS
const getWithdrawals = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = { type: 'withdrawal' };
    if (status) filter.status = status;

    const withdrawals = await Transaction.find(filter)
      .populate('user', 'email phone balance')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Transaction.countDocuments(filter);

    res.json({ success: true, withdrawals, total, page: parseInt(page) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get withdrawals' });
  }
};

// ── APPROVE WITHDRAWAL
const approveWithdrawal = async (req, res) => {
  try {
    const { transactionId, adminNote } = req.body;

    const transaction = await Transaction.findById(transactionId).populate('user');
    if (!transaction || transaction.type !== 'withdrawal')
      return res.status(404).json({ success: false, message: 'Withdrawal not found' });

    if (transaction.status !== 'pending')
      return res.status(400).json({ success: false, message: `Transaction already ${transaction.status}` });

    const user = await User.findById(transaction.user._id);
    user.totalWithdrawn += transaction.amount;
    await user.save();

    transaction.status     = 'approved';
    transaction.approvedBy = req.admin._id;
    transaction.approvedAt = new Date();
    transaction.adminNote  = adminNote || '';
    await transaction.save();

    res.json({
      success: true,
      message: `✅ Withdrawal of ₹${transaction.amount} approved. Please transfer to user manually.`,
      withdrawDetails: {
        method:      transaction.withdrawMethod,
        amount:      transaction.amount,
        bankDetails: transaction.bankDetails,
        upiId:       transaction.upiId,
        userEmail:   transaction.user.email,
        userPhone:   transaction.user.phone
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to approve withdrawal' });
  }
};

// ── REJECT WITHDRAWAL (refund balance)
const rejectWithdrawal = async (req, res) => {
  try {
    const { transactionId, rejectReason } = req.body;

    const transaction = await Transaction.findById(transactionId).populate('user');
    if (!transaction || transaction.type !== 'withdrawal')
      return res.status(404).json({ success: false, message: 'Withdrawal not found' });

    if (transaction.status !== 'pending')
      return res.status(400).json({ success: false, message: `Transaction already ${transaction.status}` });

    // Refund balance to user
    const user = await User.findById(transaction.user._id);
    user.balance += transaction.amount;
    await user.save();

    transaction.status       = 'rejected';
    transaction.rejectedAt   = new Date();
    transaction.rejectReason = rejectReason || 'Rejected by admin';
    await transaction.save();

    res.json({
      success: true,
      message: `❌ Withdrawal rejected. ₹${transaction.amount} refunded to user balance.`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to reject withdrawal' });
  }
};

// ── GET ALL USERS
const getUsers = async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const filter = {};
    if (search) {
      filter.$or = [
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search } }
      ];
    }

    const users = await User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await User.countDocuments(filter);

    res.json({ success: true, users, total, page: parseInt(page) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get users' });
  }
};

// ── BAN / UNBAN USER
const toggleBan = async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.isBanned = !user.isBanned;
    await user.save();

    res.json({
      success: true,
      message: user.isBanned ? `🚫 User ${user.email} has been banned` : `✅ User ${user.email} has been unbanned`,
      isBanned: user.isBanned
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to toggle ban' });
  }
};

// ── MANUALLY ADJUST BALANCE
const adjustBalance = async (req, res) => {
  try {
    const { userId, amount, reason } = req.body;
    if (!userId || amount === undefined)
      return res.status(400).json({ success: false, message: 'userId and amount required' });

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const balanceBefore = user.balance;
    user.balance = Math.max(0, user.balance + amount);
    await user.save();

    await Transaction.create({
      user:          user._id,
      type:          amount > 0 ? 'bonus' : 'refund',
      amount:        Math.abs(amount),
      status:        'completed',
      adminNote:     reason || 'Manual adjustment by admin',
      approvedBy:    req.admin._id,
      approvedAt:    new Date(),
      balanceBefore,
      balanceAfter:  user.balance
    });

    res.json({
      success: true,
      message: `✅ Balance adjusted. New balance: ₹${user.balance}`,
      newBalance: user.balance
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to adjust balance' });
  }
};

// ── UPDATE PAYMENT SETTINGS
const updatePaymentSettings = async (req, res) => {
  try {
    const {
      upiId, upiName, bankName, accountName,
      accountNumber, ifscCode, accountType,
      qrImageBase64, minDeposit, minWithdrawal,
      depositEnabled, withdrawalEnabled
    } = req.body;

    let settings = await PaymentSettings.findOne();
    if (!settings) settings = new PaymentSettings();

    if (upiId         !== undefined) settings.upiId         = upiId;
    if (upiName       !== undefined) settings.upiName       = upiName;
    if (bankName      !== undefined) settings.bankName      = bankName;
    if (accountName   !== undefined) settings.accountName   = accountName;
    if (accountNumber !== undefined) settings.accountNumber = accountNumber;
    if (ifscCode      !== undefined) settings.ifscCode      = ifscCode;
    if (accountType   !== undefined) settings.accountType   = accountType;
    if (qrImageBase64 !== undefined) settings.qrImageBase64 = qrImageBase64;
    if (minDeposit    !== undefined) settings.minDeposit    = minDeposit;
    if (minWithdrawal !== undefined) settings.minWithdrawal = minWithdrawal;
    if (depositEnabled    !== undefined) settings.depositEnabled    = depositEnabled;
    if (withdrawalEnabled !== undefined) settings.withdrawalEnabled = withdrawalEnabled;

    settings.updatedAt = new Date();
    await settings.save();

    res.json({ success: true, message: '✅ Payment settings updated!', settings });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update payment settings' });
  }
};

// ── GET PAYMENT SETTINGS
const getPaymentSettings = async (req, res) => {
  try {
    let settings = await PaymentSettings.findOne();
    if (!settings) settings = await PaymentSettings.create({});
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get settings' });
  }
};

module.exports = {
  getDashboard, getDeposits, approveDeposit, rejectDeposit,
  getWithdrawals, approveWithdrawal, rejectWithdrawal,
  getUsers, toggleBan, adjustBalance,
  updatePaymentSettings, getPaymentSettings
};
