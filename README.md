# node-express — containerised Express 5 + Postgres

A minimal Express 5 service (`GET /health`, `GET /users`) packaged with a
multi-stage, non-root Docker build and run alongside Postgres 17 with a single
command.

## Requirements

- Docker Engine with the Compose v2 plugin (`docker compose ...`)

No local Node.js is required to run the stack — everything runs in containers.

## Quick start

```bash
docker compose up -d          # builds the api image, starts Postgres + api
```

`docker compose up` automatically merges `docker-compose.yml` with
`docker-compose.override.yml` (dev mode: bind-mounted source + hot-reload +
published port). Wait ~15–30 s for health, then:

```bash
curl -s http://localhost:3000/health   # {"status":"ok","uptime":...}
curl -s http://localhost:3000/users    # [{"id":1,"name":"Ada Lovelace",...}, ...]
```

Check status / logs and tear down:

```bash
docker compose ps
docker compose logs -f api
docker compose down            # stop & remove containers, KEEP the DB volume
docker compose down -v         # also delete the Postgres data volume
```

### Endpoints

| Method | Path      | Description                                   |
| ------ | --------- | --------------------------------------------- |
| GET    | `/health` | Liveness probe (no DB dependency). Used by `HEALTHCHECK`. |
| GET    | `/users`  | Returns rows from the Postgres `users` table. |

## Dev vs CI

- **Local dev** (`docker compose up`): the override adds a `./src` bind mount,
  runs `npm run dev` (`node --watch`) for hot-reload, and publishes port 3000.
- **CI / prod-like** (`docker compose -f docker-compose.yml ...`): the base file
  alone has no source bind mount and no hot-reload, so it is a valid standalone
  stack:

  ```bash
  docker compose -f docker-compose.yml config   # validates, no ./src bind mount
  ```

## Image size — multi-stage vs naive single-stage

Built from the same source:

| Image                        | Dockerfile        | Size       |
| ---------------------------- | ----------------- | ---------- |
| `node-express-api:latest`    | `Dockerfile`      | **231 MB** |
| `node-express-naive:latest`  | `Dockerfile.naive`| **1.14 GB** |

Reproduce:

```bash
docker build -t node-express-api:latest .
docker build -f Dockerfile.naive -t node-express-naive:latest .
docker images node-express-api
docker images node-express-naive
```

**Why the ~5× difference:** the multi-stage image ships a `slim` base with
*production-only* dependencies and just the `src/` artifact, whereas the naive
image bakes in the full ~1.1 GB `node:22` base, all `devDependencies`
(supertest), and the entire build context.

## Verifying Postgres persistence

Data lives in the named volume `pgdata`, so it survives `docker compose down`
(without `-v`). Verified with:

```bash
# 1. create a table + row
docker compose exec -T postgres psql -U app -d appdb \
  -c "CREATE TABLE persistence_check (id serial PRIMARY KEY, note text);
      INSERT INTO persistence_check (note) VALUES ('survived the restart');"

# 2. tear the stack down WITHOUT -v (volume is kept)
docker compose down

# 3. bring it back up
docker compose up -d --wait

# 4. the row is still there
docker compose exec -T postgres psql -U app -d appdb -c "SELECT * FROM persistence_check;"
#  id |         note
# ----+----------------------
#   1 | survived the restart
```

Running `docker compose down -v` instead removes `pgdata` and the table is gone
on the next `up`.

## Project layout

| Path                          | Purpose                                             |
| ----------------------------- | --------------------------------------------------- |
| `src/`                        | Express service (app, server bootstrap, routes, db) |
| `test/`                       | supertest suite (run by the builder stage)          |
| `Dockerfile`                  | Multi-stage, non-root, healthcheck                  |
| `Dockerfile.naive`            | Single-stage build, for size comparison only        |
| `.dockerignore`               | Keeps `node_modules`, `.git`, `.env`, docs out of context |
| `docker-compose.yml`          | Base stack (CI-friendly)                            |
| `docker-compose.override.yml` | Dev overrides (bind mount, hot-reload, port)        |

## Notes on secrets

The demo DB credentials are passed as runtime `environment:` in
`docker-compose.yml`, **not** via Dockerfile `ENV` — anything baked into an
image layer stays there permanently. Real secrets belong in Docker secrets or
an external secrets manager.
