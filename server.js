require('dotenv').config();
const express  = require('express');
const mongoose = require('mongoose');
const cors     = require('cors');

const app = express();

// ── Middleware ────────────────────────────────────────────
app.use(cors({
  origin: [
    process.env.CLIENT_URL || 'http://localhost:3000',
    'http://localhost:5500',
    'http://127.0.0.1:5500',
    /\.netlify\.app$/,
    /\.vercel\.app$/,
  ],
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Health check ──────────────────────────────────────────
app.get('/health', (_, res) => res.json({ status:'ok', platform:'LostTrace', time: new Date() }));

// ── API Routes ────────────────────────────────────────────
app.use('/api/auth',          require('./routes/auth'));
app.use('/api/items',         require('./routes/items'));
app.use('/api/messages',      require('./routes/messages'));
app.use('/api/claims',        require('./routes/claims'));
app.use('/api/notifications', require('./routes/notifications'));

// ── 404 handler ───────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: `Route ${req.path} not found` }));

// ── Global error handler ──────────────────────────────────
app.use((err, req, res, next) => {
  console.error('🔴 Error:', err.message);
  res.status(err.statusCode || 500).json({ error: err.message || 'Server error' });
});

// ── Connect DB & Start ────────────────────────────────────
const PORT = process.env.PORT || 5000;

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('✅ MongoDB connected');
    app.listen(PORT, () => console.log(`🚀 LostTrace API running on port ${PORT}`));
  })
  .catch(err => {
    console.error('❌ MongoDB connection failed:', err.message);
    process.exit(1);
  });
