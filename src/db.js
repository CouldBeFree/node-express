const { Pool } = require('pg');

// Lazy pool: no socket is opened until the first query runs. Connection
// details come from the runtime environment (docker-compose), never baked
// into an image layer — secrets in ENV/layers would live in the image forever.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Idempotent schema + seed. Safe to run on every boot: it only creates the
// table if missing and only seeds when the table is empty, so data that
// survived a restart (named volume) is left untouched.
async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id    SERIAL PRIMARY KEY,
      name  TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE
    )
  `);

  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM users');
  if (rows[0].count === 0) {
    await pool.query(
      `INSERT INTO users (name, email) VALUES ($1, $2), ($3, $4), ($5, $6)`,
      [
        'Ada Lovelace', 'ada@example.com',
        'Alan Turing', 'alan@example.com',
        'Grace Hopper', 'grace@example.com',
      ]
    );
  }
}

module.exports = { pool, initDb };
