const express = require('express');
const router  = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { adminProtect } = require('../middleware/authMiddleware');
const {
  getSports, getOdds, getLiveMatches,
  placeBet, getMyBets, getAllBets, settleBet
} = require('../controllers/sportsController');

// Public
router.get('/sports',  getSports);      // get all available sports
router.get('/odds',    getOdds);        // get odds for a sport
router.get('/live',    getLiveMatches); // get live matches

// User (auth required)
router.post('/bet',    protect, placeBet);   // place bet
router.get('/my-bets', protect, getMyBets);  // my bet history

// Admin
router.get('/all-bets',   adminProtect, getAllBets);  // all bets
router.post('/settle',    adminProtect, settleBet);   // settle bet result

module.exports = router;