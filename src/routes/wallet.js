const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/balance', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT balance_kobo FROM wallets WHERE user_id=$1',
      [req.user.sub]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Wallet not found' });
    const kobo = Number(result.rows[0].balance_kobo);
    res.json({ balance_kobo: kobo, balance: kobo / 100 });
  } catch (error) { next(error); }
});

router.get('/transactions', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id,type,status,amount_kobo,reference,description,created_at
       FROM wallet_transactions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100`,
      [req.user.sub]
    );
    res.json({ transactions: result.rows });
  } catch (error) { next(error); }
});

router.post('/fund/create-account', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id,name,email,phone,paystack_customer_code,paystack_dva,paystack_bank_name
       FROM users WHERE id=$1`,
      [req.user.sub]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });
    const user = result.rows[0];

    if (!user.paystack_customer_code) {
      const customerResponse = await paystack('POST', '/customer', {
        email: user.email,
        first_name: user.name,
        phone: user.phone || undefined
      });
      const customer = customerResponse.data;
      if (!customer?.customer_code) throw providerError('Paystack did not return a customer code');
      user.paystack_customer_code = customer.customer_code;
      await pool.query(
        'UPDATE users SET paystack_customer_code=$1,updated_at=NOW() WHERE id=$2',
        [user.paystack_customer_code, user.id]
      );
    }

    if (!user.paystack_dva) {
      const accountResponse = await paystack('POST', '/dedicated_account', {
        customer: user.paystack_customer_code
      });
      const account = accountResponse.data;
      if (!account?.account_number) throw providerError('Paystack did not return a dedicated account number');
      user.paystack_dva = account.account_number;
      user.paystack_bank_name = account.bank?.name || 'Paystack bank account';
      await pool.query(
        `UPDATE users SET paystack_dva=$1,paystack_bank_name=$2,updated_at=NOW()
         WHERE id=$3`,
        [user.paystack_dva, user.paystack_bank_name, user.id]
      );
    }

    res.json({
      account_number: user.paystack_dva,
      bank_name: user.paystack_bank_name,
      account_name: user.name
    });
  } catch (error) { next(error); }
});

async function paystack(method, endpoint, body) {
  if (!process.env.PAYSTACK_SECRET_KEY) {
    const error = new Error('Paystack is not configured');
    error.status = 503;
    error.expose = true;
    throw error;
  }
  const response = await fetch(`https://api.paystack.co${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.status !== true) {
    throw providerError(payload.message || 'Paystack request failed');
  }
  return payload;
}

function providerError(message) {
  const error = new Error(message);
  error.status = 502;
  error.expose = true;
  return error;
}

module.exports = router;
