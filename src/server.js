const app = require('./app');
const { pool, initDb } = require('./db');

const PORT = process.env.PORT || 3000;

async function start() {
  // Under docker-compose the database is guaranteed reachable here because the
  // api waits on `depends_on: postgres: condition: service_healthy`.
  try {
    await initDb();
    console.log('Database initialised');
  } catch (err) {
    // /health stays up even if the DB init fails, so the failure is visible
    // via /users rather than crash-looping the container.
    console.error('Database initialisation failed:', err.message);
  }

  const server = app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });

  // Graceful shutdown: Docker sends SIGTERM on `stop`/`down`; close the HTTP
  // server and the pg pool before exiting so no connections are left dangling.
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
