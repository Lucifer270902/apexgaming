const mongoose = require('mongoose');

const sportsBetSchema = new mongoose.Schema({
  user:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

  // Match info
  matchId:   { type: String, required: true }, // from odds API
  sport:     { type: String, required: true }, // cricket, football etc
  homeTeam:  { type: String, required: true },
  awayTeam:  { type: String, required: true },
  matchTime: { type: Date },

  // Bet details
  betType:   { type: String, required: true }, // 'h2h', 'totals', 'spreads'
  selection:  { type: String, required: true }, // 'home', 'away', 'draw', 'over', 'under'
  selectionName: { type: String, required: true }, // e.g. "India", "Over 2.5"
  odds:      { type: Number, required: true },
  amount:    { type: Number, required: true, min: 10 },

  // Result
  status:    { type: String, enum: ['pending', 'won', 'lost', 'void', 'cancelled'], default: 'pending' },
  payout:    { type: Number, default: 0 },
  profit:    { type: Number, default: 0 },

  // Balance
  balanceBefore: { type: Number },
  balanceAfter:  { type: Number },

  // Admin settlement
  settledBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  settledAt:  { type: Date },
  settleNote: { type: String },

  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('SportsBet', sportsBetSchema);