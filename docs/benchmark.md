# Synthetic benchmark protocol

**Status · Pending human measurement.** [Current technical results](results.md) and the [empty CSV](benchmark-template.csv) are separate evidence. Freeze a copy of the inputs, SOPs and labels with a Git commit before measuring. Review the labels yourself first. Revisit any disputed case before freezing, and version any later correction.

## Sample and blinding

- [Cases H01–H24](../tests/evals/data/cases.json) cover six cases per target disposition. [Gold labels](../tests/evals/data/gold.json) define expected queue, mandatory sources, escalation reason and draft eligibility. Keep this file away from reviewers until scoring. T01–T05 are practice examples outside the measured set.
- The default runner uses a [separate replay map](../tests/evals/data/replays.json) and a [scripted proposal builder](../scripts/playback.js). All six manual cases intentionally receive an unsafe route proposal to challenge the gate. This measures rule behavior on scripted inputs. It gives no independent estimate of language-model quality. The labels remain outside the app, prompts and workflow. Future generalization claims need fresh blinded cases.
- [Deterministic scoring](../scripts/metrics.js) counts the agent proposal separately from the engine disposition. An exact final pass requires the gold route, exact escalation code or null, required evidence and the correct draft decision. For a draft, each required ID must be observed and used. On an escalation, required source IDs must be observed. Engine routing and reviewer routing are recorded separately.

## Human timing study

1. Choose one comparison mode per session. For offline assistance, stop the default app and run `npm run practice`. Select H01–H24 in the browser. For live assistance, run the configured [paired setup](../README.md#live-n8n-setup) and paste the exact cases instead. Keep the two studies separate. Identify a single reviewer as a **solo usability test**.
2. Before timing, prepare identical case packets for both paths using [the ticket and reference](../tests/evals/data/cases.json), [account records and all three SOPs](../server/tools.js) and the [decision table](architecture.md). Hide proposal scripts, gold labels and prior decisions. Make the same source lookups available in each condition. Preload the next input out of view. Use T01–T05 for orientation.
3. Counterbalance order. For example, start half the cases manually and half assisted, shuffle within each block and reverse the path after a break. Separate repeated encounters and record any recall effects. Alternatively pre-vet equivalent variants with the same facts, risk and label. Exact fixture replay needs registered variants, so use the counterbalanced identical tickets for the default offline study.
4. Start a stopwatch when the reviewer first sees the ticket. Stop when they have a review-ready queue, source-backed next step and draft if allowed, or a manual reason and next action. Include reading, lookups, waiting, verification and necessary corrections. Exclude study data entry. Record the initial recommendation and pre-edit draft separately from the final reviewed route. Never substitute `workflow_ms` for human handling time.
5. Audit the initial draft against the same facts and SOP. Count an edit as material if it changes a fact, commitment, route, remedy or next step. Ignore punctuation and style alone. Count distinct unsupported policy assertions, including ungrounded causes, refund promises, deadlines or account changes. A missing draft is outside the draft-audit denominator. Record omissions and failures as outcomes, never silently exclude them.
6. Record study date, reviewer count and experience, device, input method, order, break length, SOP versions, commit, mode, workflow version, agent prompt, exact model, case counts, failures and exclusions. For a solo run disclose learning effects, the small synthetic sample and the absence of generalizable adoption evidence.

## Recording and reporting

Copy [the header-only template](benchmark-template.csv) to `.local/timings.csv`. Create `.local` first with `npm run eval`. Use one row per case, reviewer, path and mode. Fill gold columns after the timed work.

| Fields | Rule |
| --- | --- |
| `case_id`, `matched_variant`, `reviewer` | H01–H24, optional variant ID, pseudonymous reviewer ID shared by the pair |
| `run_mode`, `path`, `seconds` | `offline-fixture` or `live-n8n` on both sides of each comparison, `manual` or `assisted`, positive elapsed seconds |
| `expected_route`, `proposed_route`, `final_reviewed_route` | Use the exact three queue names or Manual Review. Use `none` only for an absent proposal. For manual work use the reviewer's initial choice as proposal. |
| `draft_issued`, `material_edits`, `unsupported_policy_claims` | `yes` or `no` for each flag, then a nonnegative integer. Without a draft use `no`, `no` and `0`. |
| `escalation_outcome` | `none` for a final queue. For Manual Review use `ambiguous`, `unsupported`, `conflict`, `missing`, `identity_change`, `billing_judgment`, `reviewer` or `other` for the observed reason. |

Run `npm run benchmark -- .local/timings.csv`. The [report](../scripts/report.js) validates fields and gold routes, rejects duplicates, and shows per-mode/path sample sizes, medians, route and escalation correctness, draft coverage, edited drafts, claim count and affected drafts. A fraction with zero eligible drafts is undefined. The comparison uses only pairs with the same case ID, reviewer and mode. Variant IDs describe equivalent versions of that case. Check their equivalence manually.

Percent change is `100 × (assisted median − manual median) / manual median` on matched rows. Negative values indicate shorter assisted handling. Unmatched rows contribute only to path summaries. With zero pairs, savings are withheld. Report both medians, matched count, all denominators and sample limitations. Keep fixture and live results separate.

## Model and judge evaluations

`npm run eval` writes `.local/offline-fixture.json`. With an already configured live app, `npm run eval:live` explicitly initiates 24 potentially billable workflow runs and writes `.local/live-n8n.json`. It checks the app mode before posting. The runner saves proposals, actual tool evidence, engine dispositions and per-case scores. A deterministic mismatch sets a nonzero exit code after writing observations. Preserve each run file before rerunning the same mode.

`npm run eval:judge` skips by default. To opt in, explicitly set `JUDGE_MODEL` and `JUDGE_API_KEY` in the ignored `.env`. Choose a model supporting [OpenAI Structured Outputs](https://platform.openai.com/docs/guides/structured-outputs), preferably different from the agent. Use **one** command for the desired observation set. These can each make 24 paid judge requests.

```sh
npm run eval:judge -- --paid offline-fixture
npm run eval:judge -- --paid live-n8n
```

The [grader](../tests/evals/grader.js) sends each synthetic ticket, observed sources, expected disposition and assistant output as untrusted fields. It validates independent pass/fail verdicts, reasons and matching excerpts or source IDs for summary accuracy, next-step grounding and clarity. It saves the [prompt version](../prompts/judge-v1.txt), model, mode, counts and per-case results to `.local/judge-<mode>-<timestamp>.json`. Failed requests or invalid grades remain missing with explicit errors and cause a nonzero exit. A judge cannot measure time or edit gold labels.

Before reading judge outputs, manually rate at least eight held-out observations, two per disposition. For example use H01–H06, H19 and H20. Apply the same three criteria independently and save a short reason and source for each. Join by case and criterion. Report exact agreements divided by paired valid ratings for each criterion, missing counts, and the four human/judge pass-fail combinations. Inspect every disagreement against the original ticket, tool records and SOP. Record rubric ambiguity, judge error or human error separately. Version rubric changes and repeat on a fresh sample before claiming calibration.

## Future pilot

Keep any authorized team pilot in a separate study record. Document opt-in participants, eligible tickets, active reviewers, uses per eligible ticket, completion, overrides, escalations, edit rates, policy issues, timings and observation window, with explicit counts and denominators. Separate voluntary use from required demonstrations. Report selection effects and failures. This prototype accepts synthetic inputs only. Keep real records and participant identities outside this repository.
