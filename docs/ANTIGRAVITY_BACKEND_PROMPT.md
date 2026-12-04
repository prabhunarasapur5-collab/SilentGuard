# Antigravity Master Prompt — SilentGuard Backend MVP

You are implementing the backend for **SilentGuard**, an application reliability and silent-failure detection platform.

## Mandatory source of truth
Before coding, read these repository files completely:
- `docs/API_CONTRACT.md`
- `docs/DETECTION_RULES.md`

They define the exact API, data models, scan scope, issue rules, comparison semantics, and safety boundaries. Follow them. Do not invent alternative endpoint names or response shapes. If a requirement is technically impossible in the current environment, explain the limitation and propose the smallest contract-preserving adjustment before changing the contract.

## Repository boundaries
- This repository also contains a separately generated frontend.
- Work only inside `/backend` and, when necessary, update documentation under `/docs`.
- Do not rewrite, reformat, delete, or rename frontend files.
- Do not replace the frontend's package configuration or scripts.
- Do not commit API keys, passwords, cookies, tokens, `.env` files, browser profiles, or scan data.
- Keep the backend independently runnable with its own `package.json` and README/instructions.

## Product truth
SilentGuard is not a generic AI code reviewer. It scans observable behaviour of a deployed website using deterministic browser/network checks, stores evidence, compares scans, and uses AI only to explain recorded findings.

A URL scan cannot inspect private databases, private source code, authenticated workflows, or hidden business calculations. Never claim those were tested. A successful HTTP 200 does not prove that the application operation worked correctly. A silent failure may be reported only when a configured assertion has an expected result and the observed result does not satisfy it.

## Preferred implementation
Use a clean, maintainable Node.js + TypeScript backend:
- Express REST API
- Playwright with Chromium for browser scans
- SQLite persistence for the hackathon MVP
- Deterministic detection rules in their own module
- A background scan worker so `POST .../scans` returns `202` promptly
- A diagnostics provider interface; Gemini API integration may be used through a backend-only environment variable, with a deterministic fallback if unavailable
- Zod or an equivalent runtime validator for incoming requests and environment variables

Use current stable compatible package versions. Commit the lockfile. Keep dependencies lean. Do not introduce a large queue/database/cloud stack for this local MVP.

## Required structure
Create a structure similar to:

```text
backend/
  src/
    app.ts
    server.ts
    config/
    db/
    middleware/
    routes/
    schemas/
    services/
    scanner/
    detection/
    diagnostics/
    workers/
    types/
  tests/
  data/              # ignored by git; local SQLite database only
  .env.example
  .gitignore
  package.json
  tsconfig.json
  README.md
```

You may improve this layout, but preserve separation of concerns. Do not create a monolithic `server.ts` containing the entire application.

## Exact MVP API
Implement every endpoint in `docs/API_CONTRACT.md`:
- `GET /health`
- `POST /api/v1/projects`
- `GET /api/v1/projects`
- `GET /api/v1/projects/:projectId`
- `GET /api/v1/projects/:projectId/checks`
- `PUT /api/v1/projects/:projectId/checks`
- `POST /api/v1/projects/:projectId/scans`
- `GET /api/v1/scans/:scanId`
- `GET /api/v1/scans/:scanId/issues`
- `GET /api/v1/scans/:scanId/report`
- `GET /api/v1/projects/:projectId/scans`
- `GET /api/v1/scans/:scanId/compare?against=:baselineScanId`

Use the exact response envelope, field names, enums, status codes, and error format in the contract. Add pagination and filters as specified. Generate opaque IDs. Use ISO 8601 UTC timestamps.

## Scanner requirements
Implement the MVP scan stages with hard safety limits:
1. Root availability and final response status.
2. Same-origin page discovery with strict page/depth caps and URL normalization.
3. Uncaught browser page exceptions and first-party console errors.
4. First-party network/API request failures and 4xx/5xx responses.
5. Internal broken-link checks.
6. Configured assertions: `text_present` and `element_visible` only.
7. Consistent navigation/load timing capture.
8. Deterministic issue classification and stable fingerprints.
9. Evidence-backed diagnostic report and persistence.

Do not treat console warnings as defects. Do not automatically treat third-party request failures as application defects. Deduplicate repeated symptoms. Store the evidence needed to justify every issue.

### Assertion semantics
- Checks are configured per project using the API contract.
- Only run checks after the relevant page has loaded.
- If the page could not load, mark the check `not_evaluated`; do not create a failed assertion.
- Never execute user-provided JavaScript or arbitrary code.
- A failed configured assertion creates `assertion_failure` with expected and observed evidence.

### Baseline and comparison
- First successfully completed scan is the baseline; a failed scan does not establish the baseline.
- Later scans are follow-up scans.
- Match findings using stable fingerprints from the rule ID + normalized location/signature, not random database IDs.
- New = only current; resolved = only baseline; persistent = both.
- If a page/check was not evaluated in the current scan, do not claim its previous issue is resolved.
- Compare like-for-like performance metrics only. Missing values must be `null`, not fabricated.

## Mandatory URL-scanning security
This service accepts URLs from users, so SSRF protection is a launch blocker, not optional polish.
- Allow only `http` and `https`.
- Reject localhost, loopback, private, link-local, multicast, reserved, and cloud-metadata destinations.
- Resolve DNS and validate resolved IP addresses before navigation.
- Re-check redirects and every browser subresource/request, not only the initial URL.
- Do not allow the browser to access internal services, the local machine, database ports, or cloud metadata endpoints.
- Use strict timeouts, page/depth/request/response-size caps, and an isolated browser context/process.
- Do not forward backend credentials or environment variables into browser pages.
- Do not log cookies, authorization headers, tokens, or sensitive request bodies.
- Add rate limiting, request-body size limits, CORS allow-list configuration, and safe centralized error handling.
- If a strong outbound network boundary cannot be guaranteed in the current environment, document the limitation and keep the service local-only; do not claim production-grade SSRF safety.

## AI diagnostics
- The AI receives only the persisted issue/evidence objects needed to explain the scan.
- It cannot create new findings, change severity, or change the health score.
- Each likely cause must reference issue IDs/evidence.
- Separate observed facts from hypotheses.
- Include scan limitations.
- If the AI key is missing, rate-limited, or the provider fails, still complete the scan and generate a deterministic fallback report.
- API keys stay server-side in environment variables. Add only placeholder names to `.env.example`.

## Health score
Only implement a health score if you can make it fully deterministic, stable, and documented in a single backend module. The score must not be selected by an LLM. If scoring would be arbitrary in the time available, return `healthScore: null` and let the frontend show issue counts instead. Do not fabricate dashboard metrics.

## Tests required
Write automated tests for at least:
- URL scheme validation and blocked private/loopback targets.
- Project create/list/get and invalid payload handling.
- Check configuration validation and project-origin restrictions.
- Scan state transitions and first-successful-baseline behaviour.
- Stable fingerprint generation and deduplication.
- New/resolved/persistent comparison, including not-evaluated cases.
- Report fallback when the AI provider is unavailable.
- Error response format and unknown project/scan IDs.

Add at least one small scanner integration test against a local test fixture that the test suite itself starts. Do not make normal tests depend on random public websites or unstable internet connectivity.

## Build and handoff requirements
1. Inspect the existing repo before editing and report the actual folder structure.
2. Implement only backend files; keep the frontend untouched.
3. Add backend scripts for development, build, start, test, and type-check.
4. Add `.env.example` with names and safe placeholders only.
5. Add complete setup instructions: Node version, install commands, Playwright browser install, environment variables, database location, run commands, test commands, and base API URL.
6. Run type-check, tests, and production build. Fix errors rather than merely listing them.
7. Provide a concise implementation report: endpoints implemented, scanner checks working, security controls implemented and any limitations, test/build results, and exact commands to start the backend.
8. Do not mark a feature complete unless it was actually implemented and tested.

## Priorities if time is constrained
P0: API contract, project persistence, asynchronous scan lifecycle, real Playwright root/page scan, evidence-backed issues, scan history.  
P1: assertions, stable fingerprints, scan comparison, deterministic fallback report.  
P2: Gemini explanations, richer performance metrics, screenshots.

Begin by inspecting the repository and reading the two docs. Then implement the backend in small verifiable stages. Do not ask me to redesign the product; use the contract as the agreed specification. Flag contradictions or blockers with evidence, not guesses.
