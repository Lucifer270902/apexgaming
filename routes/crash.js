const express = require('express');
const router  = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { getStates, bet, cashOut, getHistory, getMyBets } = require('../controllers/crashController');

router.get('/states',   getStates);           // public  - all game states
router.get('/history',  getHistory);          // public  - crash history
router.post('/bet',     protect, bet);        // auth    - place bet
router.post('/cashout', protect, cashOut);    // auth    - cash out
router.get('/my-bets',  protect, getMyBets);  // auth    - my bet history

module.exports = router;
