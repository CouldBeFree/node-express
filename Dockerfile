# syntax=docker/dockerfile:1

###############################################################################
# Stage 1: builder — dev dependencies + tests. Nothing here ships to prod.
###############################################################################
FROM node:22-slim AS builder
WORKDIR /app

# Copy ONLY the manifests first and install everything (incl. devDeps).
# This layer is cached and re-used until package*.json changes, so editing a
# line in src/ does NOT re-run `npm ci`.
COPY package.json package-lock.json ./
RUN npm ci

# Now bring in the rest of the source and run the build/test gate.
COPY . .
RUN npm test

###############################################################################
# Stage 2: runner — production deps + the validated source, running non-root.
###############################################################################
FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# Production-only dependencies: no supertest, no dev tooling.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy only the runtime artifact from the builder (the source that passed
# tests). Tests, Dockerfiles, compose files and docs never reach this image.
COPY --from=builder --chown=node:node /app/src ./src

# Drop root privileges — the process runs as uid 1000 (node), not 0.
USER node

EXPOSE 3000

# Hits the app's own /health endpoint using Node's built-in fetch (no curl
# needed in the slim image). Non-2xx or a connection error => unhealthy.
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
