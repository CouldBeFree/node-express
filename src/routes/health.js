const express = require('express');

const router = express.Router();

// Liveness probe. Deliberately independent of the database so the container
// reports "healthy" as soon as the HTTP server is accepting connections.
router.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

module.exports = router;
