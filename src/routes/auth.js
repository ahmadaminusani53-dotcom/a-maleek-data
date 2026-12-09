const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../db');

const router = express.Router();

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, phone, password } = req.body;
    if (!name || !email || !password || password.length < 8) {
      return res.status(400).json({ error: 'Name, email and an 8-character password are required' });
    }
    const normalizedEmail = email.toLowerCase().trim();
    const passwordHash = await bcrypt.hash(password, 12);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        'INSERT INTO users(name,email,phone,password_hash) VALUES($1,$2,$3,$4) RETURNING id,name,email,phone,role,created_at',
        [name.trim(), normalizedEmail, phone?.trim() || null, passwordHash]
      );
      await client.query('INSERT INTO wallets(user_id) VALUES($1)', [userResult.rows[0].id]);
      await client.query('COMMIT');
      const user = userResult.rows[0];
      res.status(201).json({ token: makeToken(user), user });
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === '23505') return res.status(409).json({ error: 'Email or phone already registered' });
      throw error;
    } finally {
      client.release();
    }
  } catch (error) { next(error); }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
    const result = await pool.query('SELECT id,name,email,phone,role,password_hash FROM users WHERE email=$1', [email.toLowerCase().trim()]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Invalid login details' });
    delete user.password_hash;
    res.json({ token: makeToken(user), user });
  } catch (error) { next(error); }
});

router.post('/forgot-password', async (req, res) => {
  // Password reset should generate a signed, short-lived token and send it by email.
  // It deliberately returns the same response whether or not an account exists.
  res.json({ message: 'If this account exists, password reset instructions will be sent' });
});

function makeToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

module.exports = router;
