import { randomUUID } from 'node:crypto';
import { intake, action, manual } from './schemas.js';
import { callTool, ToolError } from './tools.js';
import { replay } from './fixtures.js';
import { decide, escalate } from './gate.js';
import { requestProposal } from './transport.js';

export const DEADLINE_MS = 25000;
export const TTL_MS = 30 * 60 * 1000;
export const CAPACITY = 100;

export function createService(
  config,
  {
    send,
    log = (event) => console.info(JSON.stringify(event)),
    cases,
    clock = Date.now,
    deadlineMs = DEADLINE_MS,
    capacity = CAPACITY,
  } = {},
) {
  const { mode } = config;
  const runs = new Map();
  function prune() {
    const now = clock();
    for (const [id, run] of runs) if (run.closed && now >= run.expires) runs.delete(id);
  }
  const sweep = setInterval(prune, 60000);
  sweep.unref();

  function audit(run, event) {
    log({
      event,
      run_id: run.id,
      mode,
      tools: run.ledger.map(({ name, outcome }) => ({ name, outcome })),
      workflow_ms: run.workflow_ms,
      final_queue: run.review?.queue ?? run.result?.queue,
      escalation: run.review?.code ?? run.result?.code,
      review: run.review?.status,
    });
  }
  function tool(name, body) {
    prune();
    const run = runs.get(body?.run_id);
    const before = run?.ledger.length;
    try {
      return callTool(run, name, body, clock());
    } finally {
      if (run && run.ledger.length !== before) audit(run, 'tool');
    }
  }
  const snapshot = (run) =>
    structuredClone({
      run_id: run.id,
      mode,
      input: run.input,
      ledger: run.ledger,
      workflow_ms: run.workflow_ms,
      result: run.result,
      review: run.review,
    });

  async function triage(input) {
    input = intake.parse(input);
    prune();
    if (runs.size >= capacity) {
      const oldest = [...runs.values()].find((r) => r.closed);
      if (!oldest) throw new ToolError(503, 'busy');
      runs.delete(oldest.id);
    }
    const start = clock();
    const run = { input, id: randomUUID(), ledger: [], deadline: start + deadlineMs, closed: false };
    runs.set(run.id, run);
    audit(run, 'opened');
    let response;
    if (mode === 'offline-fixture') {
      response = replay(run, tool, cases);
    } else {
      const controller = new AbortController();
      let timer;
      const timeout = new Promise((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve({ error: 'timeout' });
        }, deadlineMs);
      });
      try {
        response = await Promise.race([
          requestProposal(config, { run_id: run.id, ...input }, controller.signal, send),
          timeout,
        ]);
      } finally {
        clearTimeout(timer);
      }
    }
    // This is the only writer of the engine result. A late promise has no run reference.
    run.closed = true;
    const finished = clock();
    run.workflow_ms = finished - start;
    run.expires = finished + TTL_MS;
    run.result = decide(run, finished >= run.deadline ? { error: 'timeout' } : response);
    run.review = {
      status: run.result.queue === manual ? 'manual_review' : 'awaiting_review',
      queue: run.result.queue,
      code: run.result.code,
    };
    audit(run, 'completed');
    return snapshot(run);
  }
  function review(id, body) {
    const { decision } = action.parse(body);
    prune();
    const run = runs.get(id);
    if (!run) throw new ToolError(404, 'expired_or_unknown');
    if (
      !run.closed ||
      !['awaiting_review', 'manual_review'].includes(run.review.status) ||
      (run.result.queue === manual && decision !== 'escalate')
    )
      throw new ToolError(409, 'review_unavailable');
    if (decision === 'escalate') {
      const detail = run.result.code ? run.result : escalate('reviewer');
      run.review = {
        status: 'escalated',
        queue: manual,
        code: detail.code,
        reason: detail.reason,
        next_action: detail.next_action,
      };
    } else run.review.status = decision === 'approve' ? 'approved' : 'needs_work';
    audit(run, 'review');
    return snapshot(run);
  }
  return { triage, review, tool, dispose: () => clearInterval(sweep) };
}
