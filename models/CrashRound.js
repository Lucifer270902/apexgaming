const mongoose = require('mongoose');

const crashRoundSchema = new mongoose.Schema({
  game: {
    type: String,
    enum: ['aviator', 'rocket', 'jetpack', 'mines'],
    required: true
  },
  roundNumber: { type: Number, required: true },

  // Crash point (multiplier where game crashes)
  crashPoint: { type: Number },

  // Timing
  status: {
    type: String,
    enum: ['waiting', 'running', 'crashed'],
    default: 'waiting'
  },
  startTime:  { type: Date },
  crashTime:  { type: Date },

  // Provably fair
  hash:       { type: String },
  seed:       { type: String },

  // Stats
  totalBets:   { type: Number, default: 0 },
  totalAmount: { type: Number, default: 0 },
  totalPayout: { type: Number, default: 0 },

  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('CrashRound', crashRoundSchema);
