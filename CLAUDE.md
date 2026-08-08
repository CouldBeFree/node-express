# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Learning project (part of a Node.js course): an Express 5 service containerised
with a multi-stage Docker build and run alongside Postgres 17 via Docker
Compose. Two endpoints: `GET /health` (DB-independent liveness) and `GET /users`
(reads the Postgres `users` table).

## Architecture

- `src/app.js` builds and exports the Express app **without** opening a port or a
  DB connection — so `test/` can import it directly (supertest, no DB needed).
- `src/server.js` is the runtime entry point: runs `initDb()` (idempotent
  `CREATE TABLE IF NOT EXISTS` + seed), then `app.listen()`, plus graceful
  shutdown on SIGTERM/SIGINT.
- `src/db.js` exports a lazy `pg` Pool (no connection until first query) and
  `initDb()`. Connection comes from `DATABASE_URL` (set at runtime by compose).
- Routes live in `src/routes/`.

## Commands

- Run the full stack: `docker compose up -d` (merges the dev override: `./src`
  bind mount, `node --watch` hot-reload, published port 3000)
- CI-style base only: `docker compose -f docker-compose.yml config`
- Local (no Docker): `npm start` / `npm run dev` — but `/users` needs a reachable
  Postgres via `DATABASE_URL`
- Tests: `npm test` (`node --test`; also run inside the Docker `builder` stage)
- Build images: `docker build -t node-express-api:latest .` and the comparison
  image `docker build -f Dockerfile.naive -t node-express-naive:latest .`

## Key constraints

- **CommonJS**, not ESM (`"type": "commonjs"`). Use `require`/`module.exports`.
- **Express 5** (not 4): async handlers that reject are auto-forwarded to error
  middleware; path-matching syntax changed (named wildcards `/*splat`, `{}` for
  optional); `app.del()`/`res.sendfile()` removed.
- **Docker invariants** (see `EXPLANATION.md` for the full rationale): keep the
  two-stage build (`builder` runs tests with devDeps; `runner` does
  `npm ci --omit=dev`), keep `COPY package*.json` before `COPY . .` for layer
  caching, keep the final stage non-root (`USER node`), and keep the base
  `docker-compose.yml` free of any `./src` bind mount (that belongs only in the
  override).
- `/health` must stay DB-independent — the Dockerfile `HEALTHCHECK` depends on it
  returning 200 as soon as the HTTP server is up.
- Secrets never go in Dockerfile `ENV` (they persist in image layers) — pass them
  as runtime `environment:` in compose.
