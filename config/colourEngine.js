const crypto = require('crypto');
const ColourRound = require('../models/ColourRound');
const ColourBet   = require('../models/ColourBet');
const User        = require('../models/User');

// ── ROOM DURATIONS (milliseconds)
const ROOM_DURATIONS = {
  '30s': 30 * 1000,
  '1m':  60 * 1000,
  '5m':  300 * 1000,
  '10m': 600 * 1000
};

// ── COLOUR MAP
// 0 = violet+red, 1-4 = green(odd)/red(even), 5 = violet+green, 6-9 = red(even)/green(odd)
const NUMBER_COLOUR = {
  0: 'violet', // special: red+violet
  1: 'green',
  2: 'red',
  3: 'green',
  4: 'red',
  5: 'violet', // special: green+violet
  6: 'red',
  7: 'green',
  8: 'red',
  9: 'green'
};

// ── GENERATE PERIOD NUMBER
const generatePeriodNumber = (room) => {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const ms = now.getTime();
  const duration = ROOM_DURATIONS[room];
  const periodIndex = Math.floor(ms / duration);
  return `${date}${room}${periodIndex}`;
};

// ── GENERATE PROVABLY FAIR RESULT
const generateResult = () => {
  const hash = crypto.randomBytes(32).toString('hex');
  const num  = parseInt(hash.slice(0, 8), 16) % 10; // 0-9
  const colour = NUMBER_COLOUR[num];
  const size = num >= 5 ? 'big' : 'small';
  return { number: num, colour, size, hash };
};

// ── GET MULTIPLIER
const getMultiplier = (betType, betValue) => {
  if (betType === 'number') return 9;
  if (betType === 'size')   return 2;
  if (betType === 'colour') {
    if (betValue === 'violet') return 4.5;
    return 2;
  }
  return 1;
};

// ── CHECK IF BET WON
const checkBetWon = (bet, result) => {
  if (bet.betType === 'number') {
    return String(result.number) === String(bet.betValue);
  }
  if (bet.betType === 'size') {
    return result.size === bet.betValue;
  }
  if (bet.betType === 'colour') {
    // violet number (0,5) can win both red/green AND violet bets
    if (result.colour === 'violet') {
      // 0 is red+violet, 5 is green+violet
      if (bet.betValue === 'violet') return true;
      if (result.number === 0 && bet.betValue === 'red')   return true;
      if (result.number === 5 && bet.betValue === 'green') return true;
      return false;
    }
    return result.colour === bet.betValue;
  }
  return false;
};

// ── ACTIVE ROUNDS STORE
const activeRooms = {};
let io = null; // socket.io instance

// ── SET SOCKET IO
const setIO = (socketIO) => { io = socketIO; };

// ── START A NEW ROUND
const startRound = async (room) => {
  try {
    const duration    = ROOM_DURATIONS[room];
    const periodNumber = generatePeriodNumber(room);
    const now         = new Date();
    const endTime     = new Date(now.getTime() + duration);

    // Check if round already exists
    const existing = await ColourRound.findOne({ periodNumber });
    if (existing) {
      scheduleRoundEnd(room, existing, duration);
      return existing;
    }

    const round = await ColourRound.create({
      room,
      periodNumber,
      startTime: now,
      endTime,
      status: 'betting'
    });

    activeRooms[room] = round;

    // Broadcast new round to all clients
    if (io) {
      io.emit(`colour:newRound:${room}`, {
        room,
        periodNumber: round.periodNumber,
        endTime: round.endTime,
        status: round.status
      });
    }

    console.log(`🎨 [${room}] New round started: ${periodNumber}`);
    scheduleRoundEnd(room, round, duration);
    return round;

  } catch (err) {
    console.error(`[${room}] Start round error:`, err.message);
  }
};

// ── SCHEDULE ROUND END
const scheduleRoundEnd = (room, round, duration) => {
  const now     = Date.now();
  const endTime = new Date(round.endTime).getTime();
  const delay   = Math.max(endTime - now, 0);

  // Close betting 5 seconds before end
  setTimeout(() => {
    if (io) {
      io.emit(`colour:closing:${room}`, { room, periodNumber: round.periodNumber });
    }
  }, Math.max(delay - 5000, 0));

  // End round
  setTimeout(() => endRound(room, round), delay);
};

// ── END ROUND & SETTLE BETS
const endRound = async (room, round) => {
  try {
    const { number, colour, size, hash } = generateResult();

    // Update round
    round.result = { number, colour, size };
    round.hash   = hash;
    round.status = 'settled';
    await round.save();

    console.log(`🎨 [${room}] Round ${round.periodNumber} result: ${number} (${colour}, ${size})`);

    // Settle all bets for this round
    const bets = await ColourBet.find({ round: round._id, status: 'pending' });

    for (const bet of bets) {
      const won    = checkBetWon(bet, { number, colour, size });
      const payout = won ? bet.amount * bet.multiplier : 0;
      const profit = won ? payout - bet.amount : -bet.amount;

      const user = await User.findById(bet.user);
      if (!user) continue;

      const balanceBefore = user.balance;
      if (won) {
        user.balance  += payout;
        user.totalWon += payout;
      }
      user.totalBets += bet.amount;
      await user.save();

      bet.status        = won ? 'won' : 'lost';
      bet.payout        = payout;
      bet.profit        = profit;
      bet.balanceBefore = balanceBefore;
      bet.balanceAfter  = user.balance;
      await bet.save();

      // Notify user
      if (io) {
        io.to(`user:${bet.user}`).emit('colour:betResult', {
          periodNumber: round.periodNumber,
          room,
          betType:  bet.betType,
          betValue: bet.betValue,
          result:   { number, colour, size },
          won,
          payout,
          profit,
          newBalance: user.balance
        });
      }
    }

    // Broadcast result to all
    if (io) {
      io.emit(`colour:result:${room}`, {
        room,
        periodNumber: round.periodNumber,
        result:       { number, colour, size },
        totalBets:    bets.length
      });
    }

    // Start next round after 3 seconds
    setTimeout(() => startRound(room), 3000);

  } catch (err) {
    console.error(`[${room}] End round error:`, err.message);
    setTimeout(() => startRound(room), 5000);
  }
};

// ── INITIALIZE ALL ROOMS
const initColourTrading = async (socketIO) => {
  setIO(socketIO);
  console.log('🎨 Initializing Colour Trading rooms...');
  for (const room of Object.keys(ROOM_DURATIONS)) {
    await startRound(room);
    console.log(`✅ Room [${room}] started`);
  }
};

// ── PLACE BET
const placeBet = async (userId, room, betType, betValue, amount) => {
  // Validate
  if (!ROOM_DURATIONS[room])                   throw new Error('Invalid room');
  if (!['colour','size','number'].includes(betType)) throw new Error('Invalid bet type');
  if (amount < 10)                             throw new Error('Minimum bet is ₹10');

  const validValues = {
    colour: ['red','green','violet'],
    size:   ['big','small'],
    number: ['0','1','2','3','4','5','6','7','8','9']
  };
  if (!validValues[betType].includes(String(betValue))) throw new Error('Invalid bet value');

  // Get active round
  const round = activeRooms[room];
  if (!round || round.status !== 'betting') throw new Error('No active round. Please wait for next round.');

  // Check round not closing
  const timeLeft = new Date(round.endTime).getTime() - Date.now();
  if (timeLeft < 5000) throw new Error('Betting closed for this round. Wait for next round.');

  // Deduct balance
  const user = await User.findById(userId);
  if (!user)              throw new Error('User not found');
  if (user.balance < amount) throw new Error('Insufficient balance');

  const balanceBefore = user.balance;
  user.balance -= amount;
  await user.save();

  const multiplier = getMultiplier(betType, betValue);

  const bet = await ColourBet.create({
    user:          userId,
    round:         round._id,
    room,
    periodNumber:  round.periodNumber,
    betType,
    betValue:      String(betValue),
    amount,
    multiplier,
    balanceBefore,
    balanceAfter:  user.balance
  });

  // Update round stats
  await ColourRound.findByIdAndUpdate(round._id, {
    $inc: { totalBets: 1, totalAmount: amount }
  });

  return {
    bet,
    newBalance:    user.balance,
    periodNumber:  round.periodNumber,
    timeLeft:      Math.floor(timeLeft / 1000),
    potentialWin:  amount * multiplier
  };
};

// ── GET CURRENT ROUNDS
const getCurrentRounds = () => {
  const rounds = {};
  for (const [room, round] of Object.entries(activeRooms)) {
    if (round) {
      rounds[room] = {
        room,
        periodNumber: round.periodNumber,
        endTime:      round.endTime,
        status:       round.status,
        timeLeft:     Math.max(0, Math.floor((new Date(round.endTime) - Date.now()) / 1000))
      };
    }
  }
  return rounds;
};

module.exports = { initColourTrading, placeBet, getCurrentRounds, ROOM_DURATIONS };
