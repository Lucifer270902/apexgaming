const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// ── GENERATE OTP
const generateOTP = () => {
  if (process.env.OTP_MOCK === 'true') return '123456'; // mock OTP
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// ── SEND OTP (mock for now)
const sendOTP = async (phone, otp, purpose) => {
  if (process.env.OTP_MOCK === 'true') {
    console.log(`📱 OTP for ${phone} [${purpose}]: ${otp}`);
    return true;
  }
  // TODO: Integrate MSG91 here when ready
  // const msg91 = require('msg91');
  // await msg91.send(phone, otp);
  return true;
};

// ── GENERATE JWT
const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// ── REGISTER
const register = async (req, res) => {
  try {
    const { email, phone, password } = req.body;

    if (!email || !phone || !password)
      return res.status(400).json({ success: false, message: 'All fields are required' });

    if (password.length < 8)
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });

    // Check existing
    const emailExists = await User.findOne({ email: email.toLowerCase() });
    if (emailExists) return res.status(400).json({ success: false, message: 'Email already registered' });

    const phoneExists = await User.findOne({ phone });
    if (phoneExists) return res.status(400).json({ success: false, message: 'Phone number already registered' });

    // Hash password
    const hashed = await bcrypt.hash(password, 12);

    // Generate OTP
    const otp = generateOTP();
    const expiry = new Date(Date.now() + process.env.OTP_EXPIRY_MINUTES * 60 * 1000);

    // Generate referral code
    const referralCode = 'APEX' + Math.random().toString(36).substring(2, 8).toUpperCase();

    // Create user (unverified)
    const user = await User.create({
      email: email.toLowerCase(),
      phone,
      password: hashed,
      referralCode,
      otp: { code: otp, expiry, purpose: 'signup' }
    });

    // Send OTP
    await sendOTP(phone, otp, 'signup');

    res.status(201).json({
      success: true,
      message: `OTP sent to ${phone}. ${process.env.OTP_MOCK === 'true' ? 'MOCK OTP: 123456' : 'Check your phone.'}`,
      userId: user._id
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ success: false, message: 'Registration failed' });
  }
};

// ── VERIFY OTP (signup)
const verifyOTP = async (req, res) => {
  try {
    const { userId, otp } = req.body;

    const user = await User.findById(userId).select('+otp');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    if (!user.otp?.code)
      return res.status(400).json({ success: false, message: 'No OTP requested' });

    if (new Date() > user.otp.expiry)
      return res.status(400).json({ success: false, message: 'OTP expired. Please request a new one.' });

    if (user.otp.code !== otp)
      return res.status(400).json({ success: false, message: 'Invalid OTP' });

    // Verify user
    user.isVerified = true;
    user.otp = undefined;
    await user.save();

    const token = generateToken(user._id);

    res.json({
      success: true,
      message: 'Phone verified! Welcome to Apex Gaming 🎮',
      token,
      user
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    res.status(500).json({ success: false, message: 'OTP verification failed' });
  }
};

// ── RESEND OTP
const resendOTP = async (req, res) => {
  try {
    const { userId } = req.body;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const otp = generateOTP();
    const expiry = new Date(Date.now() + process.env.OTP_EXPIRY_MINUTES * 60 * 1000);

    user.otp = { code: otp, expiry, purpose: 'signup' };
    await user.save();

    await sendOTP(user.phone, otp, 'signup');

    res.json({
      success: true,
      message: `OTP resent to ${user.phone}. ${process.env.OTP_MOCK === 'true' ? 'MOCK OTP: 123456' : ''}`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to resend OTP' });
  }
};

// ── LOGIN
const login = async (req, res) => {
  try {
    const { identifier, password } = req.body; // identifier = email or phone

    if (!identifier || !password)
      return res.status(400).json({ success: false, message: 'Email/phone and password are required' });

    // Find by email or phone
    const user = await User.findOne({
      $or: [
        { email: identifier.toLowerCase() },
        { phone: identifier }
      ]
    }).select('+password');

    if (!user)
      return res.status(401).json({ success: false, message: 'Invalid credentials' });

    if (user.isBanned)
      return res.status(403).json({ success: false, message: 'Your account has been banned. Contact support.' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(401).json({ success: false, message: 'Invalid credentials' });

    if (!user.isVerified)
      return res.status(401).json({
        success: false,
        message: 'Phone not verified. Please verify your phone first.',
        needsVerification: true,
        userId: user._id
      });

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user._id);

    res.json({
      success: true,
      message: 'Login successful! Welcome back 🎮',
      token,
      user
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Login failed' });
  }
};

// ── FORGOT PASSWORD - send OTP
const forgotPassword = async (req, res) => {
  try {
    const { phone } = req.body;
    const user = await User.findOne({ phone });
    if (!user) return res.status(404).json({ success: false, message: 'No account with this phone number' });

    const otp = generateOTP();
    const expiry = new Date(Date.now() + 10 * 60 * 1000);

    user.otp = { code: otp, expiry, purpose: 'reset' };
    await user.save();

    await sendOTP(phone, otp, 'reset');

    res.json({
      success: true,
      message: `OTP sent to ${phone}. ${process.env.OTP_MOCK === 'true' ? 'MOCK OTP: 123456' : ''}`,
      userId: user._id
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to send OTP' });
  }
};

// ── RESET PASSWORD
const resetPassword = async (req, res) => {
  try {
    const { userId, otp, newPassword } = req.body;

    if (newPassword.length < 8)
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });

    const user = await User.findById(userId).select('+otp +password');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    if (!user.otp?.code || user.otp.purpose !== 'reset')
      return res.status(400).json({ success: false, message: 'No reset OTP requested' });

    if (new Date() > user.otp.expiry)
      return res.status(400).json({ success: false, message: 'OTP expired' });

    if (user.otp.code !== otp)
      return res.status(400).json({ success: false, message: 'Invalid OTP' });

    user.password = await bcrypt.hash(newPassword, 12);
    user.otp = undefined;
    await user.save();

    res.json({ success: true, message: 'Password reset successfully! Please login.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Password reset failed' });
  }
};

// ── ADMIN LOGIN
const adminLogin = async (req, res) => {
  try {
    const { username, password } = req.body;
    const bcrypt = require('bcryptjs');
    const Admin = require('../models/Admin');

    if (!username || !password)
      return res.status(400).json({ success: false, message: 'Username and password required' });

    const admin = await Admin.findOne({ username }).select('+password');
    if (!admin)
      return res.status(401).json({ success: false, message: 'Invalid admin credentials' });

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch)
      return res.status(401).json({ success: false, message: 'Invalid admin credentials' });

    admin.lastLogin = new Date();
    await admin.save();

    const token = jwt.sign({ id: admin._id }, process.env.ADMIN_JWT_SECRET, { expiresIn: '24h' });

    res.json({
      success: true,
      message: 'Admin login successful',
      token,
      admin
    });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ success: false, message: 'Admin login failed' });
  }
};

module.exports = { register, verifyOTP, resendOTP, login, forgotPassword, resetPassword, adminLogin };
