const mongoose = require('mongoose');

const colourRoundSchema = new mongoose.Schema({
  room: {
    type: String,
    enum: ['30s', '1m', '5m', '10m'],
    required: true
  },
  periodNumber: {
    type: String,
    required: true,
    unique: true
  },
  // Result
  result: {
    number:  { type: Number, min: 0, max: 9 },  // 0-9
    colour:  { type: String, enum: ['red', 'green', 'violet'] },
    size:    { type: String, enum: ['big', 'small'] }  // 5-9 = big, 0-4 = small
  },
  // Timing
  startTime:  { type: Date, required: true },
  endTime:    { type: Date, required: true },
  status:     { type: String, enum: ['waiting', 'betting', 'closed', 'settled'], default: 'betting' },
  // Stats
  totalBets:   { type: Number, default: 0 },
  totalAmount: { type: Number, default: 0 },
  // Provably fair
  hash: { type: String },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('ColourRound', colourRoundSchema);
