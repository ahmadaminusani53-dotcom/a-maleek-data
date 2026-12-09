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
  if (typeof signature !== 'string' || !/^[a-f0-9]{128}$/i.test(signature)) {
    return res.status(401).send('Invalid signature');
  }
  const actualBuffer = Buffer.from(signature, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) {
    return res.status(401).send('Invalid signature');
  }

  let event;
  try { event = JSON.parse(rawBody.toString('utf8')); }
  catch { return res.status(400).send('Invalid JSON'); }
  if (event.event !== 'charge.success') return res.sendStatus(200);

  const notification = event.data || {};
  if (typeof notification.reference !== 'string' || !notification.reference) {
    return res.status(400).send('Missing transaction reference');
  }

  try {
    // Never credit directly from a webhook payload. Verify the reference with Paystack.
    const verified = await verifyTransaction(notification.reference);
    const payment = verified.data;
    if (
      !payment ||
      payment.reference !== notification.reference ||
      payment.status !== 'success' ||
      payment.currency !== 'NGN' ||
      !Number.isSafeInteger(Number(payment.amount)) ||
      Number(payment.amount) <= 0 ||
      Number(payment.amount) !== Number(notification.amount) ||
      (notification.currency && notification.currency !== payment.currency)
    ) {
      console.warn('Paystack webhook verification mismatch', notification.reference);
      return res.status(400).send('Payment verification failed');
    }

    const customerCode = payment.customer?.customer_code;
    const customerEmail = payment.customer?.email;
    if (!customerCode && !customerEmail) {
      console.warn('Verified Paystack transaction has no customer identity', payment.reference);
      return res.status(400).send('Unable to match payment to a wallet');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        `SELECT id FROM users
         WHERE ($1::text IS NOT NULL AND paystack_customer_code=$1)
            OR ($2::text IS NOT NULL AND lower(email)=lower($2))
         FOR UPDATE`,
        [customerCode || null, customerEmail || null]
      );
      const uniqueUsers = [...new Set(userResult.rows.map(row => row.id))];
      if (uniqueUsers.length !== 1) {
        await client.query('ROLLBACK');
        console.warn('Could not unambiguously match Paystack payment', payment.reference);
        return res.status(200).send('Payment not matched; no wallet was credited');
      }

      const userId = uniqueUsers[0];
      const inserted = await client.query(
        `INSERT INTO wallet_transactions
           (user_id,type,status,amount_kobo,reference,description,provider_data)
         VALUES($1,'funding','completed',$2,$3,'Paystack wallet funding',$4::jsonb)
         ON CONFLICT(reference) DO NOTHING
         RETURNING id`,
        [userId, Number(payment.amount), payment.reference, JSON.stringify(payment)]
      );

      if (inserted.rowCount === 1) {
        const wallet = await client.query(
          'UPDATE wallets SET balance_kobo=balance_kobo+$1,updated_at=NOW() WHERE user_id=$2',
          [Number(payment.amount), userId]
        );
        if (wallet.rowCount !== 1) throw new Error('Wallet missing for matched Paystack customer');
      }

      await client.query('COMMIT');
      return res.sendStatus(200);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Paystack webhook processing failed', error);
    return res.sendStatus(500);
  }
});

async function verifyTransaction(reference) {
  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
      signal: AbortSignal.timeout(15000)
    }
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.status !== true) {
    throw new Error(payload.message || 'Could not verify Paystack transaction');
  }
  return payload;
}

module.exports = router;
