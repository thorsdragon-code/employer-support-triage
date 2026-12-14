# Local verification record

**14 December 2026 · Synthetic benchmark pending**

Windows, Node.js 22.24.0 and npm 10.9.8 for the app. The [first public GitHub Actions run](https://github.com/thorsdragon-code/employer-support-triage/actions/runs/49375769305) also passed the offline checks on Ubuntu. Human handling times, paid judge scores and pilot outcomes remain unmeasured.

## Reproducible offline checks

| Check | Observed result |
| --- | --- |
| `npm ci` | Clean install from the committed lockfile |
| `npm test` | 44 passed, 0 failed, 0 skipped. Local HTTP tests use loopback and in-process stubs. |
| `npm start` | Offline fixture mode at port 3000. T01 produced a reviewable posting draft and a local approval. T05 preserved the ticket, withheld a draft and recorded escalation. |
| `npm run eval` | 24 distinct synthetic cases, six per disposition, evaluated separately from T01–T05 |
| `npm run benchmark` | 0 manual and 0 assisted rows in each mode. No timing estimate. |
| `npm run eval:judge` | Skipped by default. Only stub grader responses were tested. |

The browser check used headless Edge with keyboard submission. It exercised approval, escalation, a custom ticket containing markup, and Billing at a 360-pixel viewport. Automated axe-core scans reported zero violations on initial load, the T01 and T05 results, and mobile T02. Full screen-reader testing remains pending. See the [actual recording and transcript](demo-script.md).

## Development examples

| Case | Vetted expectation | Local outcome |
| --- | --- | --- |
| T01 | Missing paid ad, unpublished and settled | Job Posting Support, no explanation of cause |
| T02 | One posted entry and a pending authorization | Billing, no promise of a refund |
| T03 | Former admin and lockout | Account Access, verification handoff only |
| T04 | Unknown reference | Manual Review, `absent`, null draft |
| T05 | Missing posting and possible double charge | Manual Review, `tool_timeout`, null draft |

[Expected outcomes](../tests/dev-gold.json) · [HTTP checks](../tests/api.test.js)

## Held-out fixture replay

| Metric | Result |
| --- | --- |
| Scripted proposal matched label | 18/24 |
| Engine disposition matched label | 24/24 |
| Escalation reason or required absence matched | 24/24 |
| Mandatory source rule met | 24/24 |
| Draft eligibility matched | 24/24 |
| Draft issued | 18/24 |
| Required escalations detected and correctly coded | 6/6 |

H19–H24 challenge the gate with a mixed issue, contradictory posting records, missing payment evidence, an unsupported export, a refund request and an ownership transfer. Each received a scripted queue proposal. The gate rejected all six. These labels and examples were designed alongside the rules and await independent review and freeze. The results establish behavior under those conditions only.

To reproduce, run `npm run eval` and inspect `.local/offline-fixture.json` for sanitized synthetic observations, original proposals and outcomes. The file stays local. Do not treat machine workflow milliseconds as reviewer time. [Protocol and scoring definitions](benchmark.md)

## Integration evidence

- Verified the [2.49.9 image tag](https://hub.docker.com/v2/repositories/n8nio/n8n/tags/2.49.9) and inspected the matching installed n8n node definitions. Native n8n 2.49.9 ran separately on Node 24.19.0. The Docker CLI was unavailable. Compose and image startup remain untested.
- Used `n8n import:workflow --input=workflows/employer-support-triage.json` in an isolated local n8n database and `n8n export:workflow --all --output=roundtrip.json`. All seven nodes, parameters, connections and supplied settings matched after re-export. Instance metadata and temporary credentials are excluded from the repository.
- For a local wiring check, imported a separate copy with temporary Header Auth bindings, loopback tool hosts and a loopback OpenAI-compatible simulator. Published only to that isolated local n8n process. A request during startup returned an unregistered webhook error and the app showed Manual Review. Once the webhook registered, T01 traversed the actual n8n AI Agent, chat node, both authenticated HTTP tools and response node. The app received two successful outcomes and returned Job Posting Support, awaiting review. The simulator scripted both tool choices and the proposal. The temporary n8n process was stopped.
- [Adapter tests](../tests/live.test.js) stub the webhook in process. They verify the contract and failure handling. The separate n8n wiring check exercises the workflow itself. A genuine OpenAI smoke, model evaluation, judge calibration and human timings remain pending.
