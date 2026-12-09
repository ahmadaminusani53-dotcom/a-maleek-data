const express = require('express');
const crypto = require('crypto');
const { pool } = require('../db');

const router = express.Router();

router.post('/', async (req, res) => {
  const signature = req.headers['x-paystack-signature'];
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));
  const expected = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY || '').update(rawBody).digest('hex');
  if (!signature || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return res.status(401).send('Invalid signature');
  }

  let event;
  try { event = JSON.parse(rawBody.toString('utf8')); }
  catch { return res.status(400).send('Invalid JSON'); }

  if (event.event !== 'charge.success') return res.sendStatus(200);

  const data = event.data || {};
  const reference = data.reference;
  const amount = Number(data.amount);
  const userId = data.metadata?.user_id;

  if (!reference || !Number.isInteger(amount) || amount <= 0 || !userId) {
    return res.status(400).send('Incomplete transaction data');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const transaction = await client.query(
      `INSERT INTO wallet_transactions(user_id,type,status,amount_kobo,reference,description,provider_data)
       VALUES($1,'funding','completed',$2,$3,$4,$5)
       ON CONFLICT(reference) DO NOTHING RETURNING id`,
      [userId, amount, reference, 'Paystack wallet funding', JSON.stringify(data)]
    );

    if (transaction.rowCount > 0) {
      await client.query('UPDATE wallets SET balance_kobo=balance_kobo+$1,updated_at=NOW() WHERE user_id=$2', [amount, userId]);
    }
    await client.query('COMMIT');
    res.sendStatus(200);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error);
    res.sendStatus(500);
  } finally { client.release(); }
});

module.exports = router;
