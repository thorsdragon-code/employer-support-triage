# Decision rules and integration contract

## Process boundary

The reviewer's job is to establish the issue, check evidence, select a queue and decide whether a reply is safe. A single ticket can involve revenue and fulfillment. A payment and a missing posting can coexist without proving causation. The gate therefore checks both statuses before it offers the posting reply.

| Request | Minimum matching account facts | Approved intent and snippet | Owner or exception |
| --- | --- | --- | --- |
| Missing ad | `posting = unpublished`, plus `payment = settled` for a payment-related report | `check_posting` · `SOP-PST-v1#check` | Job Posting Support checks publication history |
| Possible double charge | `payment = one_posted_one_pending` | `explain_authorization` · `SOP-BIL-v1#authorization` | Billing explains the entries. Two posted charges or remedy decisions require human judgment. |
| Lockout or verification | `admin = verification_required` | `verify_identity` · `SOP-ACC-v1#verify` | Account Access provides a verification handoff. A request to change access goes to a human. |
| Mixed, unsupported, contradictory, missing or risky | Preserve available evidence and failure code | No reply | Manual Review is a disposition outside the three queues. |

The [tool catalog](../server/tools.js) defines stable account-scoped IDs, the three versioned mock procedures, approved wording and triggers. The [gate](../server/gate.js) checks provenance, required values, intent, route and relevant snippet. It rejects extra references, incorrect account prefixes, any failed lookup, inconsistent facts and declared risk. Its English text patterns cover the synthetic scenario and can miss paraphrases or flag benign language. Internal summaries remain unverified notes. A human must check the original request and evidence even when a draft passes.

## Run lifecycle

1. The browser gets the mode and synthetic inputs from `GET /api/samples`. It sends `POST /api/triage` with exactly `ticket` (1–1,500 trimmed characters) and `account_ref` (`AC-` plus four digits). Validation errors return 400. The server assigns a UUID v4.
2. In `offline-fixture`, [replay](../server/fixtures.js) matches both fields after input validation. It runs the named tool calls and supplies a scripted proposal. A mismatch produces `no_fixture`. [Practice](../scripts/practice.js) additionally registers scripted held-out examples. In `live-n8n`, [transport](../server/transport.js) calls only the configured local webhook. The model chooses the tools.
3. [The service](../server/triage.js) records outcomes, closes tool access, validates the proposal and creates one terminal engine result. Successful HTTP responses contain `run_id`, `mode`, `input`, `ledger`, `workflow_ms`, `result` and `review`. The result retains a schema-valid proposal when available, final queue, code, explanation, next action, used IDs and draft. Malformed raw output is discarded. Manual outcomes have a null draft.
4. The reviewer sends `POST /api/runs/{run_id}/review` with one `decision`. Eligible drafts take `approve`, `needs_work` or `escalate`. A manual item can only be escalated. Review is single-use. An escalation records the reviewed disposition separately, hides any earlier draft and preserves the original engine result, ticket and reason. A duplicate decision returns 409. An expired or evicted item returns 404. Re-run to create a new review item.
5. Runs live in one process for 30 minutes after closure, with lazy expiration and a minute sweep. At 100 runs, the oldest created closed item is evicted first. If all are active the API returns 503. Restart clears decisions and evidence. There is no multi-user authentication, durable case history or external send operation.

The app prints structured open, tool, completion and review events with run ID, mode, tool names/outcomes, workflow milliseconds, final queue, review status and escalation code as they become available. It excludes ticket text, account references, drafts, model notes, credentials and raw errors. The browser uses text nodes and a same-origin content policy. Local evaluation files contain full synthetic observations and are ignored by Git.

## Local integration

| Caller | Destination | Authentication and shape |
| --- | --- | --- |
| Browser | `http://127.0.0.1:3000` | Same origin. Local reviewer only. |
| App | `http://n8n:5678/webhook/employer-support-triage` | POST, `x-triage-key`, JSON `{run_id,ticket,account_ref}` |
| Agent account tool | `http://app:3000/internal/lookup_account_status` | POST, `x-tool-key`, JSON `{run_id,account_ref}` taken directly from Intake |
| Agent policy tool | `http://app:3000/internal/find_support_policy` | POST, `x-tool-key`, JSON `{run_id,topic}`. Only `posting`, `billing` or `access` can pass. |
| n8n response | Same webhook request | Success `{run_id,proposal}` where proposal is one JSON string. Error `{run_id,error}` with `provider_error` or `timeout`. |

[Compose](../compose.yaml) publishes both browser ports on IPv4 loopback. The n8n editor is at `http://127.0.0.1:5678`. Only n8n holds the agent's OpenAI credential. No secrets are embedded in the workflow. Credential selectors are deliberately unbound until the [setup steps](../README.md#live-n8n-setup) are complete. Do not expose these ports to a network. The local editor uses HTTP with secure cookies disabled for this isolated demo.

For a separate native n8n 2.49.9 installation, set `TRIAGE_MODE=live-n8n` in `.env`, keep the provided loopback webhook URL, and replace `http://app:3000` with `http://127.0.0.1:3000` on both tools in the imported copy. Set the same two Header Auth credentials in n8n. Publish and run `npm start`. The native n8n CLI was exercised on Node 24.19.0 in a separate installation. The app uses Node 22.24.0.

The [agent prompt](../prompts/agent-v1.txt) is embedded unchanged in **Propose route → Options → System Message**. The [Zod schemas](../server/schemas.js) enforce the exact keys, enums and limits. A workflow test checks for prompt drift. The model controls only policy topic selection and whether to call either tool. It cannot choose a URL, account, run ID, script, file or mutation. The account source returns a known record, `absent`, `unavailable` or simulated `timeout`. Its reference must equal the run's submitted account. Tool callbacks require an existing, open, unexpired run.

## Failure behavior

- The app has a 25-second deadline, a 16 KiB webhook response cap and a 4,096-character proposal-string limit. There are four agent iterations, four admitted tool calls per run, three seconds per HTTP tool, 18 seconds per model request and a 35-second n8n workflow timeout. There are no configured retries. The app deadline wins even if n8n continues. Late callbacks receive 409 while the closed run exists. A late response cannot replace a result.
- `timeout`, `provider_error`, `connection_error` and `invalid_response` identify integration failures. A recorded tool failure takes precedence over subsequent model claims. A simulated account timeout yields `tool_timeout` immediately. Invalid authenticated tool parameters on an open run record a failure. Unknown runs and unauthorized requests never receive data.
- `provenance`, `missing`, `mismatch` and `conflict` distinguish an unseen citation, an omission, an inapplicable route or snippet, and inconsistent evidence. Unsupported requests, mixed symptoms, explicit access changes and billing judgment also stop draft assembly. The UI shows the reason and a concrete manual action.
- For an unexpected T01 result, check the mode, production webhook path, workflow publication, both Header Auth assignments, model availability, exact tool URLs and the run trace. With Compose, inspect `docker compose ps` and `docker compose logs app` locally. Never paste credentials or raw execution records into the repository. Real model choices vary.

See [n8n CLI import and publication](https://docs.n8n.io/deploy/host-n8n/configure-n8n/use-the-command-line) and the [AI Agent documentation](https://docs.n8n.io/integrations/builtin/cluster-nodes/root-nodes/n8n-nodes-langchain.agent/).
