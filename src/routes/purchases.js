const express = require('express');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/data', (req, res) => {
  res.json({
    networks: ['MTN', 'AIRTEL', 'GLO', '9MOBILE'],
    status: 'pending-official-mele-data-plan-list'
  });
});

router.post('/data', (req, res) => {
  res.status(503).json({
    error: 'MELE DATA purchase is disabled until the official sandbox endpoint, authentication style and plan IDs are configured'
  });
});

router.post('/airtime', (req, res) => {
  res.status(503).json({
    error: 'MELE DATA purchase is disabled until the official sandbox endpoint and authentication style are configured'
  });
});

router.get('/:reference', (req, res) => {
  res.status(503).json({
    error: 'MELE DATA transaction status is disabled until the official sandbox endpoint is configured'
  });
});

module.exports = router;
