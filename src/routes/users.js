const express = require('express');
const { pool } = require('../db');

const router = express.Router();

router.get('/users', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, email FROM users ORDER BY id'
    );
    res.json(rows);
  } catch (err) {
    // Express 5 forwards rejected async handlers automatically, but being
    // explicit keeps the intent obvious.
    next(err);
  }
});

module.exports = router;
