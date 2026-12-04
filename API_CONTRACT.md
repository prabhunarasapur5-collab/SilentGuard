# SilentGuard API Contract — MVP v1

**Status:** Frontend/backend integration contract  
**API prefix:** `/api/v1`  
**Primary workflow:** Register a public website → start a scan → poll scan status → view evidence-backed results → compare with an earlier scan.

This contract is the source of truth for the Google AI Studio frontend and the Antigravity backend. If implementation details change, update this file before changing either side independently.

---

## 1. MVP boundaries

### Included in v1
- Register and list website projects.
- Run an on-demand browser scan of a publicly reachable website.
- Check site availability, navigation/page loading, browser runtime errors, failed first-party network/API requests, broken internal links, and basic page-load timings.
- Save scan results and history.
- Compare a scan with an earlier scan for the same project.
- Generate a diagnostic explanation from recorded evidence. The diagnostic layer must not invent a root cause.
- Establish a baseline automatically from the first completed scan for a project.

### Not claimed by v1
- 24/7 monitoring or scheduled scans.
- Access to private databases, source code, authenticated user journeys, or internal business calculations from a URL alone.
- Proof that a business operation is correct merely because the page returned HTTP 200.
- Automatic code fixes.
- Safe execution of uploaded ZIP files or arbitrary repository code.

**Silent-failure rule:** A silent business-logic failure can only be reported when a defined assertion/check has an expected result and the observed result differs. Without an assertion, report only observable symptoms (for example, a failed request or missing expected page content), not an unverified business-logic bug.

---

## 2. Base URL and conventions

- Local example: `http://localhost:4000/api/v1`
- Production frontend reads the backend base URL from an environment variable, for example `VITE_API_BASE_URL` or the framework equivalent.
- JSON request and response bodies use `Content-Type: application/json`.
- Timestamps are ISO 8601 UTC strings, for example `2026-12-04T15:30:00.000Z`.
- IDs are opaque strings (UUIDs recommended). The frontend must not parse IDs.
- URLs must be absolute `http` or `https` URLs.
- All list endpoints use `limit` and `offset` pagination.
- A successful scan request is asynchronous and returns HTTP `202 Accepted` with a scan ID.

---

## 3. Data models

### Project

```json
{
  "id": "prj_123",
  "name": "Storefront",
  "url": "https://example.com",
  "createdAt": "2026-12-04T15:30:00.000Z",
  "updatedAt": "2026-12-04T15:30:00.000Z",
  "checksCount": 2,
  "latestScan": {
    "id": "scn_456",
    "status": "completed",
    "healthScore": 92,
    "completedAt": "2026-12-04T15:35:00.000Z"
  }
}
```

`latestScan` is `null` when no scan has completed.

### Scan

```json
{
  "id": "scn_456",
  "projectId": "prj_123",
  "targetUrl": "https://example.com",
  "status": "completed",
  "scanKind": "baseline",
  "startedAt": "2026-12-04T15:30:00.000Z",
  "completedAt": "2026-12-04T15:35:00.000Z",
  "progress": {
    "stage": "completed",
    "percent": 100,
    "message": "Scan completed"
  },
  "summary": {
    "healthScore": 92,
    "critical": 0,
    "high": 1,
    "medium": 2,
    "low": 3,
    "info": 1,
    "pagesChecked": 5,
    "requestsChecked": 31,
    "durationMs": 18400
  },
  "error": null
}
```

Allowed `status`: `queued | running | completed | failed | cancelled`  
Allowed `scanKind`: `baseline | follow_up`  
Allowed progress stages: `queued | launching_browser | checking_pages | checking_requests | checking_links | measuring_performance | analysing_results | generating_diagnostics | completed | failed`

A scan is `baseline` when it is the first successfully completed scan for that project. A failed first attempt does not establish a baseline.

### DetectedIssue

```json
{
  "id": "iss_789",
  "fingerprint": "sha256:stable-rule-and-location-fingerprint",
  "title": "Product API returned HTTP 500",
  "description": "A first-party request failed while the product page was loading.",
  "category": "api_failure",
  "severity": "high",
  "confidence": "high",
  "status": "new",
  "pageUrl": "https://example.com/products/42",
  "evidence": [
    {
      "type": "http_response",
      "timestamp": "2026-12-04T15:32:02.000Z",
      "message": "GET /api/products/42 returned 500",
      "url": "https://example.com/api/products/42",
      "httpStatus": 500
    }
  ],
  "observedAt": "2026-12-04T15:32:02.000Z",
  "suggestedInvestigation": "Inspect the server logs for the product endpoint and verify its dependency responses.",
  "diagnostic": null
}
```

Allowed `category`: `availability | navigation | broken_link | browser_error | api_failure | performance | assertion_failure | security_notice`  
Allowed `severity`: `critical | high | medium | low | info`  
Allowed `confidence`: `high | medium | low`  
Allowed `status`: `new | persistent | resolved`

`fingerprint` should be stable across scans for the same rule and normalized location, so comparison can match recurring findings. Do not use a random ID as the comparison key.

### DiagnosticReport

```json
{
  "scanId": "scn_456",
  "generatedAt": "2026-12-04T15:36:00.000Z",
  "summary": "The scan found one high-severity API failure and two medium-severity issues.",
  "keyFindings": [
    "The product API returned HTTP 500 on the product detail page."
  ],
  "likelyCauses": [
    {
      "text": "The product service may be failing or returning an unhandled server error.",
      "confidence": "medium",
      "basedOnIssueIds": ["iss_789"]
    }
  ],
  "recommendedActions": [
    "Check server logs for GET /api/products/42.",
    "Retry the endpoint and inspect its dependency responses."
  ],
  "limitations": [
    "The scan did not access private database state or authenticated workflows."
  ]
}
```

Every cause or recommendation must be grounded in `basedOnIssueIds` or explicit scan evidence. Phrase uncertain explanations as possibilities, not facts.

---

## 4. Endpoints

### 4.1 Health check

`GET /health`

Response `200`:

```json
{
  "status": "ok",
  "service": "silentguard-api",
  "timestamp": "2026-12-04T15:30:00.000Z"
}
```

This endpoint is outside `/api/v1` so hosting platforms can use it as a health probe.

### 4.2 Register a project

`POST /api/v1/projects`

Request:

```json
{
  "name": "Storefront",
  "url": "https://example.com"
}
```

Response `201`:

```json
{
  "project": {
    "id": "prj_123",
    "name": "Storefront",
    "url": "https://example.com",
    "createdAt": "2026-12-04T15:30:00.000Z",
    "updatedAt": "2026-12-04T15:30:00.000Z",
    "latestScan": null
  }
}
```

Validation: `name` 1–80 characters; URL must be absolute HTTP/HTTPS; reject localhost, loopback, private, link-local, multicast, and reserved IP ranges (including after DNS resolution). Reject redirects that resolve to blocked destinations. This is required SSRF protection, not optional polish.

### 4.3 List projects

`GET /api/v1/projects?limit=20&offset=0`

Response `200`:

```json
{
  "items": [],
  "pagination": { "limit": 20, "offset": 0, "total": 0 }
}
```

### 4.4 Get one project

`GET /api/v1/projects/:projectId`

Response `200`:

```json
{ "project": { "id": "prj_123", "name": "Storefront", "url": "https://example.com", "createdAt": "2026-12-04T15:30:00.000Z", "updatedAt": "2026-12-04T15:30:00.000Z", "latestScan": null } }
```

### 4.5 Configure explicit application checks (silent-failure assertions)

`GET /api/v1/projects/:projectId/checks`

Response `200`:

```json
{
  "items": [
    {
      "id": "chk_001",
      "type": "text_present",
      "name": "Product page shows a price",
      "pageUrl": "https://example.com/products/42",
      "selector": "[data-testid='product-price']",
      "expectedText": "₹",
      "severity": "high",
      "enabled": true
    }
  ]
}
```

`PUT /api/v1/projects/:projectId/checks` replaces the project's check set (maximum 20 checks for MVP).

Request:

```json
{
  "checks": [
    {
      "type": "text_present",
      "name": "Product page shows a price",
      "pageUrl": "https://example.com/products/42",
      "selector": "[data-testid='product-price']",
      "expectedText": "₹",
      "severity": "high",
      "enabled": true
    },
    {
      "type": "element_visible",
      "name": "Checkout button is visible",
      "pageUrl": "https://example.com/cart",
      "selector": "[data-testid='checkout-button']",
      "severity": "medium",
      "enabled": true
    }
  ]
}
```

Response `200`: `{ "items": [ ...saved checks with generated id fields... ] }`.

MVP supported check types:
- `text_present`: the selector (or page body when omitted) must contain `expectedText`.
- `element_visible`: the CSS selector must resolve to a visible element.

Checks must target the project's origin only. Validate selectors and input lengths, cap execution time, and never execute user-supplied JavaScript. A failed configured check creates an `assertion_failure` issue with expected and observed evidence. A check that is disabled is not run. If a check cannot be evaluated because the page did not load, report it as `not_evaluated` in scan metadata rather than marking it as a failed business assertion.

These assertions are the MVP's defensible way to detect silent failures: a page can load successfully while an expected output or control is missing. They do not prove the correctness of hidden calculations or database state.

### 4.6 Start a scan

`POST /api/v1/projects/:projectId/scans`

Request:

```json
{
  "options": {
    "maxPages": 8,
    "checkInternalLinks": true,
    "captureScreenshots": false
  }
}
```

All options are optional. Backend must enforce safe server-side limits; it must not trust client-supplied limits. If omitted, use server defaults.

Response `202`:

```json
{
  "scan": {
    "id": "scn_456",
    "projectId": "prj_123",
    "targetUrl": "https://example.com",
    "status": "queued",
    "scanKind": "baseline",
    "startedAt": "2026-12-04T15:30:00.000Z",
    "completedAt": null,
    "progress": { "stage": "queued", "percent": 0, "message": "Scan queued" },
    "summary": null,
    "error": null
  }
}
```

Return `404` if project does not exist. Return `409` if the project already has an active scan (one active scan per project for MVP). The backend must run browser work in a background job/worker after returning `202`; do not hold the HTTP request open for the entire scan.

### 4.7 Get scan status and summary

`GET /api/v1/scans/:scanId`

Response `200`: `{ "scan": { ...Scan } }`  
Use this endpoint for frontend polling while status is `queued` or `running` (suggested polling interval: 1.5–2.5 seconds; stop on a terminal status).

### 4.8 Get scan findings

`GET /api/v1/scans/:scanId/issues?severity=high&status=new&limit=50&offset=0`

Response `200`:

```json
{
  "items": [],
  "pagination": { "limit": 50, "offset": 0, "total": 0 }
}
```

Severity/status filters are optional. Issue objects follow `DetectedIssue` above.

### 4.9 Get diagnostic report

`GET /api/v1/scans/:scanId/report`

Response `200`:

```json
{ "report": { "scanId": "scn_456", "generatedAt": "2026-12-04T15:36:00.000Z", "summary": "...", "keyFindings": [], "likelyCauses": [], "recommendedActions": [], "limitations": [] } }
```

Return `409` with error code `REPORT_NOT_READY` while diagnostics are still being generated. The scan itself may already be completed.

### 4.10 List a project's scan history

`GET /api/v1/projects/:projectId/scans?limit=20&offset=0`

Response `200`:

```json
{
  "items": [],
  "pagination": { "limit": 20, "offset": 0, "total": 0 }
}
```

Newest scans first. Include the `Scan` summary fields in every item; do not include all issue evidence in the history response.

### 4.11 Compare two scans

`GET /api/v1/scans/:scanId/compare?against=:baselineScanId`

Both scans must belong to the same project and be completed. Response `200`:

```json
{
  "comparison": {
    "projectId": "prj_123",
    "baselineScanId": "scn_100",
    "currentScanId": "scn_456",
    "comparedAt": "2026-12-04T15:40:00.000Z",
    "issueCounts": {
      "new": 1,
      "resolved": 2,
      "persistent": 1
    },
    "healthScore": { "before": 95, "after": 88, "delta": -7 },
    "performance": {
      "loadTimeMs": { "before": 1400, "after": 1800, "delta": 400, "deltaPercent": 28.57 }
    },
    "newIssues": [],
    "resolvedIssues": [],
    "persistentIssues": []
  }
}
```

Match issues by stable `fingerprint`, not by database ID. If the baseline has no comparable metric, return `null` for that metric instead of fabricating a delta. Return `400` if `against` is missing/invalid and `409` if either scan is not complete or they belong to different projects.

---

## 5. Standard error format

All API errors use this shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The URL must use HTTP or HTTPS.",
    "details": [
      { "field": "url", "issue": "Invalid URL scheme" }
    ],
    "requestId": "req_123"
  }
}
```

Common HTTP statuses:
- `400` invalid request/query parameters.
- `404` project or scan not found.
- `409` conflicting active scan, scan not complete, or report not ready.
- `413` request body too large.
- `429` rate limit exceeded.
- `500` unexpected server error (do not expose stack traces or secrets).
- `502` target could not be reached by the scanner, when the scan itself cannot be created or initialized.

Use stable machine-readable error `code` values. Frontend should show `message` and never assume all failures are network failures.

---

## 6. Scan engine: required MVP behaviour

The backend should collect deterministic evidence first, then optionally call the LLM to explain it.

1. **Availability:** navigate to the registered URL; record navigation failure and final HTTP status.
2. **Page discovery:** crawl same-origin internal links only, with a strict page cap, depth cap, timeout, and deduplication.
3. **Browser behaviour:** collect uncaught page errors and console errors. Console warnings are not automatically defects.
4. **Configured assertions:** execute enabled `text_present` and `element_visible` checks. Create assertion failures only when an evaluated expected condition is not met; distinguish failures from checks that could not be evaluated.
5. **Network/API:** record failed requests and HTTP 4xx/5xx responses. Distinguish first-party from third-party requests; third-party failures should not automatically be high severity.
6. **Broken links:** check discovered internal links with safe request handling; avoid unbounded crawling.
7. **Performance:** record available navigation timing values consistently. Compare like-for-like metrics only; do not describe a single load-time sample as a full Core Web Vitals assessment.
8. **Classification:** apply deterministic rules and stable fingerprints. Avoid duplicate issues for the same root symptom on the same page.
9. **Diagnostics:** pass only relevant finding evidence to the AI. Require the report to distinguish observed facts from hypotheses and include limitations.
10. **Persistence:** save the scan, metrics, issues, evidence, and report. Failed scans must retain a useful failure reason.

### Health score
If a score is shown, it must be calculated from disclosed deterministic rules and issue severities. Keep the scoring function in one backend module and document it in the UI (tooltip/info panel). Never let the LLM choose the score. If no defensible score has been implemented, show issue counts and omit the score rather than inventing one.

---

## 7. Security and operational requirements

- **SSRF protection is mandatory:** validate scheme, resolve DNS, block private/reserved/link-local/loopback destinations, re-check every redirect, and prevent DNS-rebinding bypasses as far as the runtime allows.
- Run Playwright in an isolated worker/container with timeouts, memory limits, and no access to internal service credentials.
- Block access to cloud metadata endpoints and internal network ranges.
- Limit pages, depth, redirects, request count, response size, and total scan duration.
- Do not execute user-uploaded code in v1. Do not accept ZIP/repository scans in the MVP UI as a working feature.
- Do not log secrets, cookies, authorization headers, or full sensitive request bodies.
- Apply request body limits, rate limits, CORS allow-list configuration, and input validation.
- For hackathon demo without accounts, clearly treat the service as a single-user/demo environment. Add authentication and per-user project isolation before public production use.
- Keep API keys in backend environment variables. Never send provider keys to the browser or commit `.env` files.

---

## 8. Frontend integration rules

- Use this contract's types as the frontend TypeScript interfaces.
- Keep all HTTP calls in a single API/service layer; UI components must not hardcode endpoint URLs.
- Show scan states from the API (`queued`, `running`, `completed`, `failed`, `cancelled`); do not fake progress percentages.
- Poll `GET /scans/:scanId` until terminal status, then load issues and report.
- Treat `latestScan: null`, `summary: null`, and unavailable report as normal states.
- Demo/sample data must be visibly labelled **Demo data**. Never display demo data as a real scan.
- If backend is unavailable, show a connection error and preserve the ability to inspect clearly labelled demo data.
- If the target blocks iframe embedding, show an **Open website in new tab** fallback. The iframe preview is not proof that the backend scanner can reach the site.

---

## 9. Suggested implementation order for Antigravity

1. Create project structure, environment configuration, database schema, and `/health`.
2. Implement project create/list/get endpoints and validation.
3. Implement asynchronous scan lifecycle and persistence (queued/running/completed/failed).
4. Implement Playwright availability, page discovery, runtime errors, network failures, links, and navigation timing.
5. Implement deterministic issue rules and stable fingerprints.
6. Implement issue list, scan history, and scan comparison.
7. Implement evidence-grounded diagnostic report generation, with a deterministic fallback if the AI provider is unavailable.
8. Add API tests for validation, SSRF rejection, scan lifecycle, persistence, issue matching, comparison, and failure paths.

**Definition of done:** A real public test URL can be registered, scanned, and retrieved through the API; findings contain concrete evidence; a second scan can be compared with the first; failures are reported honestly; and the API contract matches the frontend service layer.
