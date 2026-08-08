const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');

// These tests run during the Docker `builder` stage (npm test). They exercise
// the app in-process via supertest and never touch the database, so they need
// no running Postgres to pass.

test('GET /health returns 200 and status ok', async () => {
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

test('unknown route returns 404 JSON', async () => {
  const res = await request(app).get('/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'Not Found');
});
