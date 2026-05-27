const { placeCrashBet, cashout, getAllGameStates, getGameState } = require('../config/crashEngine');
const CrashRound = require('../models/CrashRound');
const CrashBet   = require('../models/CrashBet');

// ── GET ALL GAME STATES
const getStates = async (req, res) => {
  try {
    const states = getAllGameStates();
    res.json({ success: true, states });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get states' });
  }
};

// ── PLACE BET
const bet = async (req, res) => {
  try {
    const { game, amount, autoCashout } = req.body;
    if (!game || !amount)
      return res.status(400).json({ success: false, message: 'game and amount are required' });

    const result = await placeCrashBet(req.user._id, game, parseFloat(amount), autoCashout ? parseFloat(autoCashout) : null);

    res.json({
      success: true,
      message: `✅ Bet placed on ${game}!`,
      ...result
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// ── CASHOUT
const cashOut = async (req, res) => {
  try {
    const { game } = req.body;
    if (!game)
      return res.status(400).json({ success: false, message: 'game is required' });

    const result = await cashout(req.user._id, game);

    res.json({
      success: true,
      message: `💰 Cashed out at ${result.multiplier}x! Won ₹${result.payout}`,
      ...result
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

// ── GET ROUND HISTORY
const getHistory = async (req, res) => {
  try {
    const { game = 'aviator', limit = 20 } = req.query;
    const rounds = await CrashRound.find({ game, status: 'crashed' })
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .select('roundNumber crashPoint createdAt');

    res.json({ success: true, rounds });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get history' });
  }
};

// ── GET MY BET HISTORY
const getMyBets = async (req, res) => {
  try {
    const { game, page = 1, limit = 20 } = req.query;
    const filter = { user: req.user._id };
    if (game) filter.game = game;

    const bets = await CrashBet.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await CrashBet.countDocuments(filter);
    res.json({ success: true, bets, total });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get bets' });
  }
};

module.exports = { getStates, bet, cashOut, getHistory, getMyBets };
