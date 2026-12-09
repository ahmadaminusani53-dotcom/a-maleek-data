const express = require('express');
const crypto = require('crypto');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/data', (req, res) => {
  res.json({ networks: ['MTN', 'AIRTEL', 'GLO', '9MOBILE'], message: 'Configure live plan IDs from MELE DATA' });
});

router.post('/data', async (req, res, next) => {
  try {
    const { network, phone, plan_id } = req.body;
    if (!network || !phone || !plan_id) return res.status(400).json({ error: 'network, phone and plan_id are required' });
    res.status(501).json({ error: 'MELE DATA purchase integration needs the official endpoint and plan mapping' });
  } catch (error) { next(error); }
});

router.post('/airtime', async (req, res, next) => {
  try {
    const { network, phone, amount } = req.body;
    if (!network || !phone || !amount) return res.status(400).json({ error: 'network, phone and amount are required' });
    res.status(501).json({ error: 'MELE DATA purchase integration needs the official endpoint and live plan mapping' });
  } catch (error) { next(error); }
});

router.get('/:reference', (req, res) => {
  res.status(501).json({ error: 'MELE DATA transaction status integration pending official endpoint documentation' });
});

module.exports = router;
