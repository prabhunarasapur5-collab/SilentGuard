# SilentGuard Backend

Backend REST API for **SilentGuard**, implemented in Node.js + TypeScript + Express + SQLite.

## Requirements

- **Node.js:** `>= 20.0.0` (verified on `v24.20.0`)
- **SQLite:** bundled via `better-sqlite3` (database stored locally in `./data/silentguard.db` by default)

## Setup

1. Navigate to the backend directory:

   ```bash
   cd backend
   ```

2. Install dependencies and the Playwright Chromium browser binary:

   ```bash
   npm.cmd install
   npx.cmd playwright install chromium
   ```

   > **Windows PowerShell note:** If `npm` fails with a `PSSecurityException` on `npm.ps1`, run `npm.cmd` and `npx.cmd` instead.

3. Create your local `.env` file from `.env.example`:

   ```bash
   cp .env.example .env
   ```

## Environment Variables

See [`.env.example`](./.env.example) for all supported variables:

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Runtime mode (`development`, `test`, `production`) |
| `PORT` | `4000` | HTTP server port |
| `HOST` | `127.0.0.1` | Bind address |
| `CORS_ORIGIN` | `http://localhost:5173,http://localhost:3000` | Comma-separated allowed frontend origins |
| `DATABASE_PATH` | `./data/silentguard.db` | SQLite file path (or `:memory:` for tests) |
| `JSON_BODY_LIMIT` | `100kb` | Maximum JSON request body size |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window in milliseconds |
| `RATE_LIMIT_MAX_REQUESTS` | `600` | Max requests per IP per window (excludes `GET /health` and `GET /api/v1/scans/:scanId`) |
| `SCAN_MAX_PAGES_DEFAULT` | `8` | Default page cap per scan |
| `SCAN_MAX_PAGES_LIMIT` | `20` | Server-enforced hard page cap |
| `SCAN_MAX_DEPTH` | `3` | Maximum internal crawl depth |
| `SCAN_PAGE_TIMEOUT_MS` | `20000` | Per-page navigation timeout (ms) |
| `SCAN_TOTAL_TIMEOUT_MS` | `120000` | Overall scan timeout (ms) |
| `GEMINI_API_KEY` | _(empty)_ | Optional server-side Gemini API key |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model identifier |

## Running & Testing

- **Development server (watch mode):**
  ```bash
  npm.cmd run dev
  ```
- **Type-check:**
  ```bash
  npm.cmd run typecheck
  ```
- **Run tests:**
  ```bash
  npm.cmd test
  ```
- **Production build:**
  ```bash
  npm.cmd run build
  ```
- **Run built server:**
  ```bash
  npm.cmd start
  ```

## Base URLs (Stage 1)

- Health check: `http://localhost:4000/health`
- API prefix (upcoming stages): `http://localhost:4000/api/v1`
