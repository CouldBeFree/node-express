const express = require('express');
const healthRoutes = require('./routes/health');
const userRoutes = require('./routes/users');

// Builds the Express app WITHOUT opening a port or a DB connection, so it can
// be imported directly by the test suite.
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(healthRoutes);
app.use(userRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not Found' });
});

// Error-handling middleware (4 args — Express uses the arity to detect it).
app.use((err, req, res, next) => {
  console.error(err.stack);
  res
    .status(err.status || 500)
    .json({ error: err.message || 'Internal Server Error' });
});

module.exports = app;

