const mongoose = require('mongoose');

const colourBetSchema = new mongoose.Schema({
  user:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  round:  { type: mongoose.Schema.Types.ObjectId, ref: 'ColourRound', required: true },
  room:   { type: String, enum: ['30s', '1m', '5m', '10m'], required: true },
  periodNumber: { type: String, required: true },

  // What user bet on
  betType:  { type: String, enum: ['colour', 'size', 'number'], required: true },
  betValue: { type: String, required: true }, // 'red','green','violet','big','small','0'-'9'

  amount: { type: Number, required: true, min: 10 },

  // Multipliers
  // colour: red/green = 2x, violet = 4.5x
  // size: big/small = 2x
  // number: 0-9 = 9x
  multiplier: { type: Number, required: true },

  // Result
  status:  { type: String, enum: ['pending', 'won', 'lost'], default: 'pending' },
  payout:  { type: Number, default: 0 },
  profit:  { type: Number, default: 0 },

  // Balance
  balanceBefore: { type: Number },
  balanceAfter:  { type: Number },

  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('ColourBet', colourBetSchema);
