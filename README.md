# Employer Support Triage Assistant

A fictional Client Success team needs to decide who owns a ticket and what it can safely say. This app checks account facts against approved procedures, prepares a reply when the evidence supports one, and leaves the decision with a reviewer.

**Synthetic benchmark pending** · 44 local tests passed · 24/24 scripted cases reached their expected final disposition · No human timing or real-model results yet.

[Watch the 29-second offline demo (GIF)](docs/assets/demo.gif) · [Download MP4](docs/assets/walkthrough.mp4) · [60-second recording plan and transcript](docs/demo-script.md) · [See a failed lookup](docs/assets/timeout.png)

![T01 in offline fixture mode. An unpublished posting and a settled charge support a Job Posting Support draft that still awaits review.](docs/assets/review.png)

[Architecture](#architecture) · [Benchmark](#benchmark) · [Tests](#tests) · [Run locally](#local-quick-start) · [Live setup](#live-n8n-setup)

## Architecture

```mermaid
flowchart TD
    A[Ticket and account reference] --> B[Express validates and opens run]
    B -->|Live webhook| C[n8n AI Agent + OpenAI chat]
    B -->|Offline| D[Scripted proposal and tool calls]
    C <-->|Scoped HTTP| E[Account lookup]
    C <-->|Scoped HTTP| F[Policy lookup]
    D --> G[App schema and evidence gate]
    C -->|JSON proposal| G
    C -->|Model or tool error| H[Manual Review · no draft]
    G -->|Evidence rejected or escalation| H
    G -->|Supported| I[Approved wording + typed facts]
    I --> J[Human review in app]
    H --> J
    B -.-> K[App stdout · run, tools, result, review]
    G -.-> K
    J -.-> K
```

The app records tool outcomes in the current run. Both modes use the same mock tools, validation, draft assembly, review state and logging. The server can veto any proposed route. No action sends a reply, transfers a real ticket or changes an account.

[Workflow JSON](workflows/employer-support-triage.json) · [Agent prompt](prompts/agent-v1.txt) · [Schema](server/schemas.js) · [Evidence gate](server/gate.js) · [Tools](server/tools.js) · [Decision table and API](docs/architecture.md) · [Gate tests](tests/gate.test.js)

## Benchmark

| Evidence | Observed locally |
| --- | --- |
| Offline fixture replay | 18/24 scripted proposals matched the target. The gate withheld all six unsafe drafts. Final disposition matched 24/24. |
| n8n 2.49.9 | CLI import and re-export matched. A local T01 run used the real n8n agent and both tools with a simulated model endpoint. |
| Real OpenAI smoke and judge | Pending. No paid calls. Docker Compose was not run. |
| Timed human benchmark and team pilot | Pending. No recorded human samples or adoption data. |

The 24 synthetic cases are separate from the five demo tickets. Replays exercise controls against known inputs. They cannot estimate model accuracy, handling-time savings or real support quality. The English keyword checks have limited coverage.

[Local results and limitations](docs/results.md) · [Measurement protocol](docs/benchmark.md) · [CSV template](docs/benchmark-template.csv) · [Judge prompt](prompts/judge-v1.txt)

## Local quick start

Use Node.js **22.24.0** and npm in the repository root. The initial dependency install needs registry access. The default demo and tests use no credentials or external services.

```sh
npm ci
npm start
```

Open [the local app](http://127.0.0.1:3000). Check for **Offline fixture mode**. Run **T01** to inspect a paid posting and approve locally. Select **T05** and run again to see a lookup timeout, the original ticket and a manual next step. An unmatched ticket/reference pair goes to Manual Review. Only enter synthetic examples.

Stop with Ctrl+C. Restarting clears review data. The app holds up to 100 runs for at most 30 minutes after completion. Use `npm run practice` instead of `npm start` to include all 24 scripted evaluation cases in the selector.

## Tests

```sh
npm test
npm run eval
npm run benchmark
npm run eval:judge
```

The last command skips paid calls. [Opt-in model and judge instructions](docs/benchmark.md#model-and-judge-evaluations) explain costs and outputs. The default report reads the empty template and withholds savings. [GitHub Actions](.github/workflows/test.yml) runs the offline checks on the pinned Node version.

Read [HTTP review tests](tests/api.test.js), [adapter and late-result tests](tests/live.test.js), [tool scope tests](tests/tools.test.js), [workflow checks](tests/workflow.test.js) and [judge parsing tests](tests/evals/grader.test.js).

## Live n8n setup

Optional. Stop the npm server first. Use Docker Compose with [n8nio/n8n:2.49.9](https://hub.docker.com/r/n8nio/n8n/tags?name=2.49.9), an OpenAI credential and a tool-capable model. A real model run may incur charges. Keep all inputs synthetic.

1. Copy [.env.example](.env.example) to `.env` with `node -e "require('node:fs').copyFileSync('.env.example','.env',1)"`. Generate three independent values with `node -e "for(let i=0;i<3;i++) console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Set `WEBHOOK_SECRET`, `TOOL_SECRET` and `N8N_ENCRYPTION_KEY` respectively. Keep the encryption key stable. [Compose](compose.yaml) selects `live-n8n` and the internal webhook URL automatically.
2. Run `docker compose up -d --build`. Open [n8n locally](http://127.0.0.1:5678), create the local owner if prompted, then open a new workflow. In the canvas menu choose **Import from File** or **Import JSON** and select [the workflow](workflows/employer-support-triage.json).
3. In **Intake → Authentication → Header Auth**, create an HTTP Header Auth credential with header name `x-triage-key` and the value of `WEBHOOK_SECRET`. On **both HTTP tools → Authentication → Generic Credential Type → Header Auth**, select a second credential with header name `x-tool-key` and the value of `TOOL_SECRET`. Under **Chat model → Credential to connect with**, add the OpenAI credential. Select the model under **Model**. The export defaults to `gpt-4.1-mini`. Leave built-in tools off.
4. **Save** and **Publish** the workflow to activate the production webhook. Reopen [the app](http://127.0.0.1:3000) and verify **Live n8n mode**. Run T01 once. Expect two successful lookups, Job Posting Support and a draft awaiting review. A Manual Review result requires inspecting the trace. A simulated result never replaces a live failure.
5. Stop with `docker compose down`. The named volume retains n8n configuration and encrypted credentials. Keep it local. See [connection paths and troubleshooting](docs/architecture.md#local-integration) and the [signed-out launch checklist](docs/publish.md).

Official references include [n8n Docker](https://docs.n8n.io/hosting/installation/docker/), [workflow import](https://docs.n8n.io/workflows/export-import/), [webhooks](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/), [AI tool parameters](https://docs.n8n.io/advanced-ai/examples/using-the-fromai-function/), [GitHub Actions for Node](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs) and [GitHub Mermaid diagrams](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams).
