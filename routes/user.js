const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const User = require('../models/User');

// Get my profile
router.get('/profile', protect, async (req, res) => {
  res.json({ success: true, user: req.user });
});

// Update profile
router.put('/profile', protect, async (req, res) => {
  try {
    const { email } = req.body;
    if (email) {
      const exists = await User.findOne({ email: email.toLowerCase(), _id: { $ne: req.user._id } });
      if (exists) return res.status(400).json({ success: false, message: 'Email already in use' });
      req.user.email = email.toLowerCase();
    }
    await req.user.save();
    res.json({ success: true, message: 'Profile updated', user: req.user });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Update failed' });
  }
});

module.exports = router;
