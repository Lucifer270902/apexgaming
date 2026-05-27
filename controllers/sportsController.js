const axios    = require('axios');
const User     = require('../models/User');
const SportsBet = require('../models/SportsBet');

const API_KEY  = process.env.ODDS_API_KEY;
const API_URL  = process.env.ODDS_API_URL || 'https://api.the-odds-api.com/v4';

// ── SPORT KEYS mapping
const SPORT_KEYS = {
  cricket:    'cricket_ipl',
  ipl:        'cricket_ipl',
  football:   'soccer_epl',
  epl:        'soccer_epl',
  laliga:     'soccer_spain_la_liga',
  tennis:     'tennis_atp_french_open',
  basketball: 'basketball_nba',
  nba:        'basketball_nba'
};

// ── ALL SPORTS we support
const ALL_SPORTS = [
  { key: 'cricket_ipl',          title: 'IPL Cricket',        emoji: '🏏' },
  { key: 'cricket_odi',          title: 'ODI Cricket',        emoji: '🏏' },
  { key: 'cricket_test_match',   title: 'Test Cricket',       emoji: '🏏' },
  { key: 'soccer_epl',           title: 'Premier League',     emoji: '⚽' },
  { key: 'soccer_spain_la_liga', title: 'La Liga',            emoji: '⚽' },
  { key: 'soccer_uefa_champs_league', title: 'Champions League', emoji: '⚽' },
  { key: 'tennis_atp_french_open',   title: 'ATP Tennis',    emoji: '🎾' },
  { key: 'basketball_nba',       title: 'NBA Basketball',     emoji: '🏀' },
  { key: 'basketball_euroleague', title: 'EuroLeague',        emoji: '🏀' }
];

// ── CACHE (save API requests)
let oddsCache = {};
let sportsCache = null;
let sportsCacheTime = null;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// ── GET AVAILABLE SPORTS
const getSports = async (req, res) => {
  try {
    // Check cache
    if (sportsCache && sportsCacheTime && Date.now() - sportsCacheTime < CACHE_DURATION) {
      return res.json({ success: true, sports: sportsCache });
    }

    const response = await axios.get(`${API_URL}/sports`, {
      params: { apiKey: API_KEY }
    });

    // Filter to sports we support & that are in season
    const available = response.data.filter(s => s.active);
    sportsCache = available.map(s => ({
      key:         s.key,
      title:       s.title,
      description: s.description,
      active:      s.active,
      hasOdds:     s.has_outrights
    }));
    sportsCacheTime = Date.now();

    res.json({
      success: true,
      sports:  sportsCache,
      remainingRequests: response.headers['x-requests-remaining']
    });
  } catch (err) {
    console.error('Get sports error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to fetch sports' });
  }
};

// ── GET ODDS FOR A SPORT
const getOdds = async (req, res) => {
  try {
    const { sport = 'soccer_epl', region = 'uk', market = 'h2h' } = req.query;

    const cacheKey = `${sport}_${region}_${market}`;
    const cached   = oddsCache[cacheKey];

    // Return cache if fresh
    if (cached && Date.now() - cached.time < CACHE_DURATION) {
      return res.json({ success: true, matches: cached.data, fromCache: true });
    }

    const response = await axios.get(`${API_URL}/sports/${sport}/odds`, {
      params: {
        apiKey:  API_KEY,
        regions: region,
        markets: market,
        oddsFormat: 'decimal'
      }
    });

    const matches = response.data.map(match => ({
      id:        match.id,
      sport:     match.sport_key,
      homeTeam:  match.home_team,
      awayTeam:  match.away_team,
      matchTime: match.commence_time,
      isLive:    new Date(match.commence_time) <= new Date(),
      bookmakers: match.bookmakers?.slice(0, 2).map(b => ({
        name:    b.title,
        markets: b.markets?.map(m => ({
          type:     m.key,
          outcomes: m.outcomes?.map(o => ({
            name:  o.name,
            price: o.price
          }))
        }))
      })),
      // Best odds across bookmakers
      bestOdds: getBestOdds(match.bookmakers, match.home_team, match.away_team)
    }));

    // Cache result
    oddsCache[cacheKey] = { data: matches, time: Date.now() };

    res.json({
      success: true,
      matches,
      remainingRequests: response.headers['x-requests-remaining'],
      sport,
      total: matches.length
    });
  } catch (err) {
    console.error('Get odds error:', err.message);
    if (err.response?.status === 401) {
      return res.status(401).json({ success: false, message: 'Invalid API key' });
    }
    if (err.response?.status === 429) {
      return res.status(429).json({ success: false, message: 'API rate limit reached. Try again later.' });
    }
    res.status(500).json({ success: false, message: 'Failed to fetch odds' });
  }
};

// ── GET BEST ODDS helper
const getBestOdds = (bookmakers, homeTeam, awayTeam) => {
  if (!bookmakers || !bookmakers.length) return null;

  let bestHome = 0, bestAway = 0, bestDraw = 0;

  for (const bm of bookmakers) {
    const h2h = bm.markets?.find(m => m.key === 'h2h');
    if (!h2h) continue;
    for (const o of h2h.outcomes) {
      if (o.name === homeTeam && o.price > bestHome) bestHome = o.price;
      if (o.name === awayTeam && o.price > bestAway) bestAway = o.price;
      if (o.name === 'Draw' && o.price > bestDraw) bestDraw = o.price;
    }
  }

  return {
    home: bestHome || null,
    away: bestAway || null,
    draw: bestDraw || null
  };
};

// ── GET LIVE MATCHES
const getLiveMatches = async (req, res) => {
  try {
    const { sport = 'soccer_epl' } = req.query;

    const response = await axios.get(`${API_URL}/sports/${sport}/scores`, {
      params: {
        apiKey:   API_KEY,
        daysFrom: 1
      }
    });

    const live = response.data.filter(m => m.completed === false && m.scores !== null);

    res.json({
      success: true,
      matches: live,
      total:   live.length
    });
  } catch (err) {
    console.error('Live matches error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to fetch live matches' });
  }
};

// ── PLACE SPORTS BET
const placeBet = async (req, res) => {
  try {
    const {
      matchId, sport, homeTeam, awayTeam, matchTime,
      betType, selection, selectionName, odds, amount
    } = req.body;

    if (!matchId || !sport || !homeTeam || !awayTeam || !betType || !selection || !odds || !amount)
      return res.status(400).json({ success: false, message: 'All bet details are required' });

    if (amount < 10)
      return res.status(400).json({ success: false, message: 'Minimum bet is ₹10' });

    if (odds < 1.01)
      return res.status(400).json({ success: false, message: 'Invalid odds' });

    // Check balance
    const user = await User.findById(req.user._id);
    if (!user)              return res.status(404).json({ success: false, message: 'User not found' });
    if (user.balance < amount) return res.status(400).json({ success: false, message: 'Insufficient balance' });

    // Deduct balance
    const balanceBefore = user.balance;
    user.balance -= amount;
    user.totalBets += amount;
    await user.save();

    const bet = await SportsBet.create({
      user:         req.user._id,
      matchId,
      sport,
      homeTeam,
      awayTeam,
      matchTime:    matchTime ? new Date(matchTime) : null,
      betType,
      selection,
      selectionName,
      odds:         parseFloat(odds),
      amount:       parseFloat(amount),
      balanceBefore,
      balanceAfter: user.balance
    });

    res.status(201).json({
      success: true,
      message: `✅ Bet placed! Potential win: ₹${(amount * odds).toFixed(2)}`,
      bet,
      newBalance:   user.balance,
      potentialWin: parseFloat((amount * odds).toFixed(2))
    });
  } catch (err) {
    console.error('Place sports bet error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to place bet' });
  }
};

// ── GET MY SPORTS BETS
const getMyBets = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = { user: req.user._id };
    if (status) filter.status = status;

    const bets = await SportsBet.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await SportsBet.countDocuments(filter);
    res.json({ success: true, bets, total });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get bets' });
  }
};

// ── ADMIN: GET ALL SPORTS BETS
const getAllBets = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.status = status;

    const bets = await SportsBet.find(filter)
      .populate('user', 'email phone')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await SportsBet.countDocuments(filter);
    res.json({ success: true, bets, total });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get bets' });
  }
};

// ── ADMIN: SETTLE BET
const settleBet = async (req, res) => {
  try {
    const { betId, result, note } = req.body;
    // result: 'won', 'lost', 'void'

    if (!betId || !result)
      return res.status(400).json({ success: false, message: 'betId and result are required' });

    if (!['won', 'lost', 'void'].includes(result))
      return res.status(400).json({ success: false, message: 'result must be won, lost or void' });

    const bet = await SportsBet.findById(betId).populate('user');
    if (!bet)
      return res.status(404).json({ success: false, message: 'Bet not found' });

    if (bet.status !== 'pending')
      return res.status(400).json({ success: false, message: `Bet already ${bet.status}` });

    const user = await User.findById(bet.user._id);

    if (result === 'won') {
      const payout = parseFloat((bet.amount * bet.odds).toFixed(2));
      user.balance  += payout;
      user.totalWon += payout;
      await user.save();

      bet.status  = 'won';
      bet.payout  = payout;
      bet.profit  = payout - bet.amount;
      bet.balanceAfter = user.balance;
    } else if (result === 'void') {
      // Refund amount
      user.balance += bet.amount;
      await user.save();
      bet.status = 'void';
      bet.payout = bet.amount;
      bet.profit = 0;
      bet.balanceAfter = user.balance;
    } else {
      bet.status = 'lost';
      bet.payout = 0;
      bet.profit = -bet.amount;
    }

    bet.settledBy  = req.admin._id;
    bet.settledAt  = new Date();
    bet.settleNote = note || '';
    await bet.save();

    res.json({
      success: true,
      message: `✅ Bet settled as ${result}. User: ${bet.user.email}`,
      bet,
      newBalance: user?.balance
    });
  } catch (err) {
    console.error('Settle bet error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to settle bet' });
  }
};

module.exports = { getSports, getOdds, getLiveMatches, placeBet, getMyBets, getAllBets, settleBet };