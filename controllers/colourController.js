const { placeBet, getCurrentRounds } = require('../config/colourEngine');
const ColourRound = require('../models/ColourRound');
const ColourBet   = require('../models/ColourBet');

// ── GET CURRENT ROUNDS (all 4 rooms)
const getRounds = async (req, res) => {
  try {
    const rounds = getCurrentRounds();
    res.json({ success: true, rounds });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get rounds' });
  }
};

// ── PLACE BET
const bet = async (req, res) => {
  try {
    const { room, betType, betValue, amount } = req.body;

    if (!room || !betType || betValue === undefined || !amount)
      return res.status(400).json({ success: false, message: 'room, betType, betValue and amount are required' });

    const result = await placeBet(req.user._id, room, betType, betValue, parseFloat(amount));

    res.json({
      success: true,
      message: `✅ Bet placed! Potential win: ₹${result.potentialWin}`,
      ...result
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// ── GET BET HISTORY
const getBetHistory = async (req, res) => {
  try {
    const { room, page = 1, limit = 20 } = req.query;
    const filter = { user: req.user._id };
    if (room) filter.room = room;

    const bets = await ColourBet.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await ColourBet.countDocuments(filter);

    res.json({ success: true, bets, total, page: parseInt(page) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get bet history' });
  }
};

// ── GET ROUND HISTORY (last results)
const getRoundHistory = async (req, res) => {
  try {
    const { room = '30s', limit = 20 } = req.query;

    const rounds = await ColourRound.find({ room, status: 'settled' })
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .select('periodNumber result createdAt');

    res.json({ success: true, rounds });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get round history' });
  }
};

// ── GET MY BETS FOR CURRENT ROUND
const getMyCurrentBets = async (req, res) => {
  try {
    const { room } = req.params;
    const rounds = getCurrentRounds();
    const currentRound = rounds[room];

    if (!currentRound)
      return res.json({ success: true, bets: [] });

    const bets = await ColourBet.find({
      user:         req.user._id,
      periodNumber: currentRound.periodNumber
    });

    res.json({ success: true, bets });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get current bets' });
  }
};

module.exports = { getRounds, bet, getBetHistory, getRoundHistory, getMyCurrentBets };
