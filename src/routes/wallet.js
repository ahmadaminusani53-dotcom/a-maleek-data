const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/balance', async (req, res, next) => {
  try {
    const result = await pool.query('SELECT balance_kobo FROM wallets WHERE user_id=$1', [req.user.sub]);
    res.json({ balance_kobo: result.rows[0]?.balance_kobo || 0, balance: (result.rows[0]?.balance_kobo || 0) / 100 });
  } catch (error) { next(error); }
});

router.get('/transactions', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id,type,status,amount_kobo,reference,description,created_at FROM wallet_transactions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100',
      [req.user.sub]
    );
    res.json({ transactions: result.rows });
  } catch (error) { next(error); }
});

router.post('/fund/create-account', async (req, res, next) => {
  try {
    const user = await pool.query('SELECT id,name,email,phone,paystack_customer_code,paystack_dva,paystack_bank_name FROM users WHERE id=$1', [req.user.sub]);
    if (!user.rows[0]) return res.status(404).json({ error: 'User not found' });

    let record = user.rows[0];
    if (!record.paystack_customer_code) {
      const customer = await paystack('POST', '/customer', {
        email: record.email,
        first_name: record.name,
        phone: record.phone || undefined
      });
      record.paystack_customer_code = customer.customer_code;
      await pool.query('UPDATE users SET paystack_customer_code=$1 WHERE id=$2', [record.paystack_customer_code, record.id]);
    }

    if (!record.paystack_dva) {
      const account = await paystack('POST', '/dedicated_account', { customer: record.paystack_customer_code });
      const dva = account.data?.account_number ? account.data : account;
      record.paystack_dva = dva.account_number;
      record.paystack_bank_name = dva.bank?.name || dva.bank_name || 'Dedicated bank account';
      await pool.query('UPDATE users SET paystack_dva=$1,paystack_bank_name=$2 WHERE id=$3', [record.paystack_dva, record.paystack_bank_name, record.id]);
    }

    res.json({ account_number: record.paystack_dva, bank_name: record.paystack_bank_name, account_name: record.name });
  } catch (error) { next(error); }
});

async function paystack(method, endpoint, body) {
  const response = await fetch(`https://api.paystack.co${endpoint}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok || data.status === false) {
    const error = new Error(data.message || 'Paystack request failed');
    error.status = 502;
    error.expose = true;
    throw error;
  }
  return data;
}

module.exports = router;
