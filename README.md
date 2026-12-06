# SilentGuard
Application Reliability &amp; Silent Failure Detection

**Evidence-Backed Silent Failure & Application Reliability Platform**

SilentGuard audits live web applications using isolated headless Chromium browsers to detect "silent failures"—scenarios where a server returns `HTTP 200 OK` to traditional uptime monitors while real users encounter broken UI elements, failing `4xx`/`5xx` background API calls, uncaught JavaScript crashes, broken links, or slow load times.

---

## Core Capabilities

- **Isolated Headless Browser Auditing:** Crawls target web applications via Playwright Chromium with strict SSRF protection (blocking private/loopback IPv4 & IPv6 ranges, non-HTTP(S) schemes, and unsafe redirects).
- **15 Deterministic Detection Rules (`SG-*`):** Evaluates availability drops, HTTP `4xx`/`5xx` API and asset failures, uncaught browser console and `pageerror` runtime exceptions, broken internal links, page load latency, and custom same-origin functional assertions (`element_visible`, `text_present`, `route_load`).
- **Cross-Scan Regression Tracking:** Generates deterministic SHA-256 issue fingerprints to diff baseline vs. follow-up scans—classifying findings as **New**, **Recurring**, or **Resolved**.
- **Evidence-Grounded AI Diagnostics:** Synthesizes structured root-cause hypotheses and prioritized fixes using Google Gemini (`gemini-2.5-flash`), backed by an automatic deterministic rule-based fallback.
- **Live API & Demo Modes:** Switch seamlessly between live containerized backend scans (**Live API**) and built-in sample fixtures (**Demo Mode**) for instant UI evaluation.

---

## Architecture & Tech Stack

```text
SilentGuard/
├── frontend/          # React, TypeScript, Vite, Tailwind CSS, Lucide Icons (Vercel)
└── backend/           # Node.js, Express, TypeScript, Zod, SQLite, Playwright, Gemini API (Docker / Render)
```

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, Lucide Icons |
| **Backend API** | Node.js, Express, TypeScript, Zod, SQLite (`better-sqlite3`) |
| **Browser Engine & Security** | Playwright (Headless Chromium), Custom DNS/IP SSRF Guard |
| **AI Diagnostics** | Google Gemini API (`gemini-2.5-flash`) with deterministic fallback |
| **Deployment** | Docker, Render (Backend Container), Vercel (Frontend Edge CDN) |

---

## Evaluator Notes

- **Backend Health Endpoint:** `https://silentguard-q9ds.onrender.com/health`
- **Cold-Start Behavior:** The backend runs on a Render free-tier container; if idle, the first live scan request takes ~50 seconds to wake the container.
- **Instant Inspection:** Toggle **Demo Mode** in the application sidebar at any time to explore pre-loaded scan telemetry, issue evidence payloads, and baseline vs. follow-up release diffs immediately.
- **Inspection Boundary:** SilentGuard performs read-only external browser audits and never modifies target application source code.

---

## Local Development

### 1. Start the Backend API (`http://localhost:4000`)

```bash
cd backend
npm install
npm run dev
```

### 2. Start the Frontend (`http://localhost:5173`)

```bash
cd frontend
npm install
npm run dev
```

### Environment Variables

- **Backend (`backend/.env`):** `PORT`, `CORS_ORIGIN`, `GEMINI_API_KEY` *(optional — falls back to deterministic diagnostics if unset)*, `SCAN_MAX_PAGES_DEFAULT`
- **Frontend (`frontend/.env`):** `VITE_API_BASE_URL` *(defaults to local backend or deployed Render URL)*
