import { z } from 'zod';
import { intake, queues, manual } from '../server/schemas.js';

export function validateSet(inputs, labels) {
  const id = z.string().regex(/^H\d\d$/);
  z.array(intake.extend({ id })).length(24).parse(inputs);
  z.array(
    z.strictObject({
      id,
      expected_queue: z.enum([...queues, manual]),
      required_sources: z.array(z.string()),
      escalation_reason: z.string().min(1).nullable(),
      draft_allowed: z.boolean(),
    }),
  )
    .length(24)
    .parse(labels);
  if (
    new Set(inputs.map((i) => i.id)).size !== 24 ||
    new Set(inputs.map((i) => i.ticket)).size !== 24 ||
    inputs.some((i) => labels.filter((l) => l.id === i.id).length !== 1) ||
    [...queues, manual].some((q) => labels.filter((l) => l.expected_queue === q).length !== 6) ||
    labels.some(
      (l) =>
        (l.expected_queue === manual) !== Boolean(l.escalation_reason) ||
        l.draft_allowed !== (l.expected_queue !== manual),
    )
  )
    throw Error('Invalid held-out set');
}
export function grade(observation, label) {
  const { id, result: r, ledger } = observation;
  const seen = ledger
    .filter((e) => e.outcome === 'ok')
    .flatMap((e) => (e.policy ? [e.policy.snippet_id] : e.facts.map((f) => f.id)));
  const sources = label.required_sources.every(
    (k) => seen.includes(k) && (!label.draft_allowed || r.used.includes(k)),
  );
  const proposed_route = r.proposal?.suggested_queue === label.expected_queue;
  const final_route = r.queue === label.expected_queue;
  const escalation = r.code === label.escalation_reason;
  const draft_rule = Boolean(r.draft) === label.draft_allowed;
  return {
    id,
    expected: label.expected_queue,
    proposed: r.proposal?.suggested_queue ?? null,
    actual: r.queue,
    reason: r.code,
    proposed_route,
    final_route,
    escalation,
    sources,
    draft_rule,
    all: final_route && escalation && sources && draft_rule,
  };
}
