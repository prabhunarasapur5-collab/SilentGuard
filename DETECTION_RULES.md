# SilentGuard Detection Rules — MVP v1

This file defines what the scanner may call a finding. The rule engine is deterministic; AI may explain findings but may not create or upgrade them without evidence.

## Severity guide

- **Critical:** the registered site's main entry point is demonstrably unavailable or the scan finds a release-blocking failure with direct evidence.
- **High:** a key first-party API/page fails, an uncaught first-party runtime error occurs, or an explicitly configured high-severity assertion fails.
- **Medium:** a non-root internal page/link fails, a non-critical assertion fails, or a repeatable-looking issue needs investigation.
- **Low:** a minor issue with limited user impact or weak impact evidence.
- **Info:** an observation or limitation, not necessarily a defect.

Do not upgrade severity based on an LLM's opinion. Severity must come from the rule, configured check, and evidence.

## Deterministic rules

| Rule ID | Detection condition | Default severity | Required evidence | Important guardrail |
|---|---|---:|---|---|
| `SG-AVAIL-001` | Root navigation fails due to DNS, TLS, connection, or timeout failure | Critical | Target URL, browser/network error, timestamp | Record the actual failure reason; distinguish scanner infrastructure failure from target failure where possible. |
| `SG-AVAIL-002` | Root URL returns HTTP 5xx | High | Final URL, HTTP status, timestamp | Do not label a 3xx redirect as failure if it reaches a valid page. |
| `SG-AVAIL-003` | Root URL returns HTTP 4xx | Medium | Final URL, HTTP status, timestamp | 401/403 may indicate access restrictions; label as access-limited/needs review, not automatically a product defect. |
| `SG-NAV-001` | Discovered same-origin page cannot be loaded or returns 5xx | High | Source page, destination URL, navigation error/status | Deduplicate repeated failures for the same normalized destination. |
| `SG-LINK-001` | Discovered same-origin internal link returns 404 or 410 | Medium | Link source page, destination URL, HTTP status | Ignore `mailto:`, `tel:`, fragments, downloads, and non-HTTP links. |
| `SG-LINK-002` | Discovered same-origin internal link returns 5xx | High | Link source page, destination URL, HTTP status | Do not blindly fetch arbitrary external links. |
| `SG-BROWSER-001` | Uncaught page exception originates from the scanned site's own page/script | High | Error message, page URL, stack/source when available | Exclude browser-extension errors and clearly identifiable third-party script errors. |
| `SG-CONSOLE-001` | First-party `console.error` occurs | Medium | Message, page URL, source location when available | Console warnings are not defects. Deduplicate repeated identical messages. |
| `SG-API-001` | First-party API request returns HTTP 5xx | High | Request URL, method, status, initiating page, timestamp | Filter or separately classify third-party requests. Never store authorization headers or sensitive bodies. |
| `SG-API-002` | First-party API request returns HTTP 4xx | Medium | Request URL, method, status, initiating page | 401/403 may be expected on unauthenticated public scans; expose as access-limited unless the context proves otherwise. |
| `SG-API-003` | First-party request fails at network level | Medium | Request URL, method, failure text, initiating page | Do not classify aborted requests caused by navigation/unload as definite failures without context. |
| `SG-CHECK-001` | A configured `text_present` assertion evaluates false | Configured value (default Medium) | Page URL, selector, expected text, observed text/empty result | Only run after page successfully loads; otherwise mark `not_evaluated`. |
| `SG-CHECK-002` | A configured `element_visible` assertion evaluates false | Configured value (default Medium) | Page URL, selector, visibility result | Invalid selector/configuration is a check configuration error, not an application defect. |
| `SG-PERF-001` | Page load timing exceeds 5,000 ms | Medium | Metric name/value, page URL, sample timestamp | Single-run timing is noisy. Report as an observed slow load, not proof of a regression. Make threshold configurable. |
| `SG-PERF-002` | Page load timing exceeds 10,000 ms | High | Metric name/value, page URL, sample timestamp | Same guardrail; do not call this a Core Web Vitals failure. |

## Silent-failure behaviour

A silent failure is only created from a configured assertion in v1:

- **Expected:** a specific piece of text exists, or a specific UI element is visible.
- **Observed:** the evaluated page does not satisfy that expectation.
- **Result:** create an `assertion_failure` issue and store the expected and observed values as evidence.

Example: A product detail route returns HTTP 200 and renders, but the configured product-price selector is empty. SilentGuard may report that the expected price output is missing. It must not claim that the price calculation is mathematically wrong unless the user provides an expected value and a check capable of validating that value.

A page that loads with changed text compared with its baseline is not automatically a defect. Dynamic dates, prices, recommendations, inventory, and personalised content can legitimately change. Baseline differences may be presented as observations until the user configures an assertion.

## Stable issue fingerprints

Build the fingerprint from stable fields, not random IDs:

`ruleId + normalized URL/path + normalized selector or error signature`

Normalize volatile query parameters where safe. Do not include timestamps, request IDs, random stack line offsets, or transient values in the fingerprint. Persist the exact raw evidence separately.

Comparison statuses:

- **New:** fingerprint exists in current scan but not in the selected baseline.
- **Resolved:** fingerprint exists in baseline but not current scan.
- **Persistent:** fingerprint exists in both scans.

If a scan failed or did not reach a page/check, do not mark its earlier issue as resolved. Mark the comparison as incomplete or keep that issue status unknown.

## Performance comparison safeguards

- Compare only the same metric from the same collection method.
- Show before, after, absolute delta, and percentage delta.
- Do not create a performance regression issue from a single sample unless a clear threshold is crossed; otherwise present it as a metric change.
- If either value is missing, display `Not available` and return `null` in the API.
- A percentage change from zero or a near-zero baseline is undefined; return `null` rather than infinity.

## AI diagnostic guardrails

1. The AI receives the issue records and evidence—not an instruction to find more bugs.
2. It may summarise observations, suggest plausible causes, and recommend investigation steps.
3. Each likely cause must reference one or more issue IDs/evidence items.
4. It must say when evidence is insufficient and list scan limitations.
5. It must not invent logs, API payloads, database values, code paths, users affected, or confirmed root causes.
6. If the AI provider fails, return a deterministic report generated from rule titles/descriptions and evidence. Scanning and saving results must still succeed.
