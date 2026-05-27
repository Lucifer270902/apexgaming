const express    = require('express');
const mongoose   = require('mongoose');
const cors       = require('cors');
const http       = require('http');
const { Server } = require('socket.io');
const rateLimit  = require('express-rate-limit');
require('dotenv').config();

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// ── MIDDLEWARE
app.use(express.json());
app.use(cors({
  origin: '*',
  credentials: true
}));

// ── RATE LIMITING
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: 'Too many requests, please try again later.' }
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: 'Too many auth attempts, please try again later.' }
});
app.use('/api/', limiter);
app.use('/api/auth/', authLimiter);

// ── ROUTES
app.use('/api/auth',   require('./routes/auth'));
app.use('/api/wallet', require('./routes/wallet'));
app.use('/api/admin',  require('./routes/admin'));
app.use('/api/user',   require('./routes/user'));
app.use('/api/colour', require('./routes/colour'));
app.use('/api/crash',  require('./routes/crash'));
app.use('/api/sports', require('./routes/sports'));

// ── HEALTH CHECK
app.get('/', (req, res) => {
  res.json({ success: true, message: '🚀 Apex Gaming API is running!', version: '2.0.0' });
});

// ── 404 HANDLER
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ── ERROR HANDLER
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ── SOCKET.IO
io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);

  // User joins their personal room for notifications
  socket.on('join:user', (userId) => {
    socket.join(`user:${userId}`);
    console.log(`👤 User ${userId} joined personal room`);
  });

  socket.on('disconnect', () => {
    console.log(`🔌 Client disconnected: ${socket.id}`);
  });
});

// ── CONNECT DB & START SERVER
mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('✅ MongoDB Connected → apexgaming database');
    const PORT = process.env.PORT || 5000;
    server.listen(PORT, () => {
      console.log(`✅ Server running on http://localhost:${PORT}`);
      console.log(`✅ WebSocket ready on ws://localhost:${PORT}`);
    });

    // Create admin
    require('./config/createAdmin')();

    // Start colour trading engine
    const { initColourTrading } = require('./config/colourEngine');
    await initColourTrading(io);
    console.log('✅ Colour Trading engine started!');

    // Start crash games engine
    const { initCrashGames } = require('./config/crashEngine');
    await initCrashGames(io);
    console.log('✅ Crash Games engine started!');
  })
  .catch(err => {
    console.error('❌ MongoDB connection failed:', err.message);
    process.exit(1);
  });