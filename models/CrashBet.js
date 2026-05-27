const mongoose = require('mongoose');

const crashBetSchema = new mongoose.Schema({
  user:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  round:       { type: mongoose.Schema.Types.ObjectId, ref: 'CrashRound', required: true },
  game:        { type: String, enum: ['aviator', 'rocket', 'jetpack', 'mines'], required: true },
  roundNumber: { type: Number, required: true },

  amount:      { type: Number, required: true, min: 10 },

  // Auto cashout - if set, auto cashout at this multiplier
  autoCashout: { type: Number, default: null },

  // Result
  status:         { type: String, enum: ['pending', 'cashedout', 'crashed'], default: 'pending' },
  cashoutAt:      { type: Number, default: null },   // multiplier when cashed out
  payout:         { type: Number, default: 0 },
  profit:         { type: Number, default: 0 },

  // Balance
  balanceBefore:  { type: Number },
  balanceAfter:   { type: Number },

  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('CrashBet', crashBetSchema);
