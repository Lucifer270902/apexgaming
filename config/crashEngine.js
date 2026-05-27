const crypto    = require('crypto');
const CrashRound = require('../models/CrashRound');
const CrashBet   = require('../models/CrashBet');
const User       = require('../models/User');

const GAMES = ['aviator', 'rocket', 'jetpack', 'mines'];
const activeGames = {};
const processingCashout = new Set();
let io = null;

const setIO = (socketIO) => { io = socketIO; };

const generateCrashPoint = () => {
  const hash = crypto.randomBytes(32).toString('hex');
  const h    = parseInt(hash.slice(0, 8), 16);
  const r    = h / 0xFFFFFFFF;
  if (r < 0.03) return 1.00;
  const crash = Math.floor((100 / (1 - r)) / 100) / 100;
  return Math.min(crash, 200);
};

const getNextRound = async (game) => {
  const last = await CrashRound.findOne({ game }).sort({ roundNumber: -1 });
  return last ? last.roundNumber + 1 : 1;
};

const startGame = async (game) => {
  try {
    const roundNumber = await getNextRound(game);
    const crashPoint  = generateCrashPoint();
    const hash        = crypto.randomBytes(32).toString('hex');

    const round = await CrashRound.create({
      game, roundNumber, crashPoint, hash, status: 'waiting'
    });

    activeGames[game] = {
      round, multiplier: 1.00, status: 'waiting', interval: null
    };

    if (io) {
      io.emit(`crash:waiting:${game}`, { game, roundNumber, waitTime: 5 });
    }

    console.log(`🚀 [${game}] Round #${roundNumber} waiting... CrashPoint: ${crashPoint}x`);
    setTimeout(() => runGame(game, round), 5000);

  } catch (err) {
    console.error(`[${game}] Start error:`, err.message);
    setTimeout(() => startGame(game), 5000);
  }
};

const runGame = async (game, round) => {
  try {
    await CrashRound.findByIdAndUpdate(round._id, { status: 'running', startTime: new Date() });
    round.status = 'running';

    activeGames[game].status     = 'running';
    activeGames[game].multiplier = 1.00;

    if (io) {
      io.emit(`crash:start:${game}`, { game, roundNumber: round.roundNumber });
    }

    console.log(`🚀 [${game}] Round #${round.roundNumber} STARTED!`);

    const interval = setInterval(async () => {
      const state = activeGames[game];
      if (!state || state.status !== 'running') {
        clearInterval(interval);
        return;
      }

      state.multiplier = Math.round((state.multiplier + 0.01) * 100) / 100;

      if (io) {
        io.emit(`crash:tick:${game}`, {
          game, multiplier: state.multiplier, roundNumber: round.roundNumber
        });
      }

      // Auto cashouts
      try {
        const pendingBets = await CrashBet.find({
          round:       round._id,
          status:      'pending',
          autoCashout: { $lte: state.multiplier, $ne: null }
        });
        for (const bet of pendingBets) {
          await processCashout(bet, state.multiplier);
        }
      } catch (e) { /* ignore */ }

      if (state.multiplier >= round.crashPoint) {
        clearInterval(interval);
        await crashGame(game, round, state.multiplier);
      }
    }, 100);

    activeGames[game].interval = interval;

  } catch (err) {
    console.error(`[${game}] Run error:`, err.message);
    setTimeout(() => startGame(game), 5000);
  }
};

const crashGame = async (game, round, finalMultiplier) => {
  try {
    await CrashRound.findByIdAndUpdate(round._id, {
      status: 'crashed', crashTime: new Date()
    });

    activeGames[game].status = 'crashed';
    console.log(`💥 [${game}] Round #${round.roundNumber} CRASHED at ${finalMultiplier}x`);

    // Mark all pending bets as crashed
    const pendingBets = await CrashBet.find({ round: round._id, status: 'pending' });
    for (const bet of pendingBets) {
      const betKey = bet._id.toString();
      if (processingCashout.has(betKey)) continue;
      processingCashout.add(betKey);
      try {
        await CrashBet.findByIdAndUpdate(bet._id, {
          status: 'crashed', payout: 0, profit: -bet.amount
        });
        if (io) {
          io.to(`user:${bet.user}`).emit('crash:lost', {
            game, roundNumber: round.roundNumber,
            crashPoint: round.crashPoint, amount: bet.amount
          });
        }
      } finally {
        processingCashout.delete(betKey);
      }
    }

    if (io) {
      io.emit(`crash:crashed:${game}`, {
        game, roundNumber: round.roundNumber, crashPoint: round.crashPoint
      });
    }

    setTimeout(() => startGame(game), 5000);

  } catch (err) {
    console.error(`[${game}] Crash error:`, err.message);
    setTimeout(() => startGame(game), 5000);
  }
};

const processCashout = async (bet, multiplier) => {
  const betKey = bet._id.toString();
  if (processingCashout.has(betKey)) return;
  processingCashout.add(betKey);
  try {
    const payout = Math.floor(bet.amount * multiplier * 100) / 100;
    const profit = payout - bet.amount;

    const user = await User.findByIdAndUpdate(
      bet.user,
      { $inc: { balance: payout, totalWon: payout } },
      { new: true }
    );
    if (!user) return;

    await CrashBet.findByIdAndUpdate(bet._id, {
      status: 'cashedout', cashoutAt: multiplier,
      payout, profit, balanceAfter: user.balance
    });

    if (io) {
      io.to(`user:${bet.user}`).emit('crash:cashedout', {
        game: bet.game, roundNumber: bet.roundNumber,
        multiplier, amount: bet.amount, payout, profit, newBalance: user.balance
      });
    }

    console.log(`💰 [${bet.game}] User cashed out at ${multiplier}x → ₹${payout}`);
    return { payout, newBalance: user.balance };

  } catch (err) {
    console.error('Cashout error:', err.message);
  } finally {
    processingCashout.delete(betKey);
  }
};

const placeCrashBet = async (userId, game, amount, autoCashout = null) => {
  if (!GAMES.includes(game))   throw new Error('Invalid game');
  if (amount < 10)             throw new Error('Minimum bet is ₹10');
  if (autoCashout && autoCashout < 1.01) throw new Error('Auto cashout must be at least 1.01x');

  const state = activeGames[game];
  if (!state) throw new Error('Game not active');
  if (state.status !== 'waiting') throw new Error('Betting is only allowed before round starts. Wait for next round.');

  const user = await User.findById(userId);
  if (!user)              throw new Error('User not found');
  if (user.balance < amount) throw new Error('Insufficient balance');

  const balanceBefore = user.balance;
  await User.findByIdAndUpdate(userId, { $inc: { balance: -amount } });

  const bet = await CrashBet.create({
    user: userId, round: state.round._id, game,
    roundNumber: state.round.roundNumber, amount,
    autoCashout: autoCashout || null,
    balanceBefore, balanceAfter: balanceBefore - amount
  });

  await CrashRound.findByIdAndUpdate(state.round._id, {
    $inc: { totalBets: 1, totalAmount: amount }
  });

  return { bet, newBalance: balanceBefore - amount };
};

const cashout = async (userId, game) => {
  const state = activeGames[game];
  if (!state || state.status !== 'running') throw new Error('Game is not running');

  const bet = await CrashBet.findOne({
    user: userId, round: state.round._id, status: 'pending'
  });
  if (!bet) throw new Error('No active bet found');

  const result = await processCashout(bet, state.multiplier);
  return { ...result, multiplier: state.multiplier };
};

const getGameState = (game) => {
  const state = activeGames[game];
  if (!state) return null;
  return {
    game, roundNumber: state.round?.roundNumber,
    multiplier: state.multiplier, status: state.status,
    crashPoint: state.status === 'crashed' ? state.round?.crashPoint : null
  };
};

const getAllGameStates = () => {
  const states = {};
  for (const game of GAMES) states[game] = getGameState(game);
  return states;
};

const initCrashGames = async (socketIO) => {
  setIO(socketIO);
  console.log('🚀 Initializing Crash Games...');
  for (const game of GAMES) {
    await startGame(game);
    console.log(`✅ [${game}] started`);
  }
};

module.exports = { initCrashGames, placeCrashBet, cashout, getAllGameStates, getGameState };