const express = require('express');
const router  = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getRounds, bet, getBetHistory,
  getRoundHistory, getMyCurrentBets
} = require('../controllers/colourController');

router.get('/rounds',              getRounds);           // public - get all active rounds
router.get('/history',             getRoundHistory);     // public - get past results
router.post('/bet',                protect, bet);        // auth   - place bet
router.get('/my-bets',             protect, getBetHistory); // auth - my bet history
router.get('/my-bets/:room',       protect, getMyCurrentBets); // auth - bets in current round

module.exports = router;
