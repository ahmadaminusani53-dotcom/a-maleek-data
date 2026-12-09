require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { pool } = require('./db');
const authRouter = require('./routes/auth');
const walletRouter = require('./routes/wallet');
const paymentRouter = require('./routes/payments');
const purchaseRouter = require('./routes/purchases');

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || false }));
app.use('/api/payments/paystack/webhook', express.raw({ type: 'application/json', limit: '1mb' }), paymentRouter);
app.use(express.json({ limit: '100kb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));

app.use(express.static('public'));
app.use('/api/auth', authRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/purchases', purchaseRouter);

app.get('/api/health', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.expose ? err.message : 'Internal server error' });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`A Maleek Data listening on port ${port}`));
