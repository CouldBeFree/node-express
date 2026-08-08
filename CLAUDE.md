# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Current state

This is a greenfield learning project (part of a Node.js course) for building an Express server. As of now there is **no source code yet** — only `package.json`/`package-lock.json` with Express installed. The `main` entry point is declared as `index.js`, but that file does not exist yet and needs to be created. There are no commits on the repo.

## Commands

- Run the server: `node index.js` (once `index.js` exists)
- Install dependencies: `npm install`
- Tests: none configured — `npm test` is the default placeholder that exits with an error. Add a real test runner before relying on it.

## Key constraints

- **CommonJS**, not ESM (`"type": "commonjs"` in package.json). Use `require(...)` / `module.exports`, not `import`/`export`.
- **Express 5** (`express@^5.2.1`), not Express 4. Watch for v5 breaking changes vs. tutorials written for v4: path-matching syntax changed (no bare `*` — use named wildcards like `/*splat`, optional params use `{}`), rejected/removed methods like `app.del()` and `res.sendfile()`, and async route handlers that reject are now forwarded to error-handling middleware automatically.
- Node v24 is available locally; native `node --watch index.js` can be used for auto-reload during development instead of adding nodemon.
