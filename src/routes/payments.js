const express = require('express');
const crypto = require('crypto');
const { pool } = require('../db');

const router = express.Router();

router.post('/', async (req, res) => {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  const signature = req.headers['x-paystack-signature'];
  if (!secret) {
    console.error('PAYSTACK_SECRET_KEY is not configured');
    return res.sendStatus(500);
  }

  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  if (
    typeof signature !== 'string' ||
    signature.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  ) {
    return res.status(401).send('Invalid signature');
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).send('Invalid JSON');
  }

  if (event.event !== 'charge.success') return res.sendStatus(200);

  const data = event.data || {};
  const reference = data.reference;
  const amount = Number(data.amount);
  const currency = data.currency;

  if (
    !reference ||
    !Number.isInteger(amount) ||
    amount <= 0 ||
    (currency && currency !== 'NGN')
  ) {
    return res.status(400).send('Incomplete or invalid transaction data');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let userId = data.metadata?.user_id;

    if (!userId && data.customer?.customer_code) {
      const found = await client.query(
        'SELECT id FROM users WHERE paystack_customer_code=$1',
        [data.customer.customer_code]
      );
      userId = found.rows[0]?.id;
    }

    if (!userId && data.customer?.email) {
      const found = await client.query(
        'SELECT id FROM users WHERE lower(email)=lower($1)',
        [data.customer.email]
      );
      userId = found.rows[0]?.id;
    }

    if (!userId) {
      await client.query('ROLLBACK');
      console.error('Paystack charge did not match a user', reference);
      return res.status(200).send('User not found');
    }

    const transaction = await client.query(
      `INSERT INTO wallet_transactions
        (user_id,type,status,amount_kobo,reference,description,provider_data)
       VALUES($1,'funding','completed',$2,$3,$4,$5)
       ON CONFLICT(reference) DO NOTHING
       RETURNING id`,
      [userId, amount, reference, 'Paystack wallet funding', JSON.stringify(data)]
    );

    if (transaction.rowCount > 0) {
      await client.query(
        'UPDATE wallets SET balance_kobo=balance_kobo+$1,updated_at=NOW() WHERE user_id=$2',
        [amount, userId]
      );
    }

    await client.query('COMMIT');
    return res.sendStatus(200);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error);
    return res.sendStatus(500);
  } finally {
    client.release();
  }
});

module.exports = router;
