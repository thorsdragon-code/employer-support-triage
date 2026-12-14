// These proposals are scripted, never inferred. Only exact ticket + reference pairs replay.
const example = (
  id,
  ticket,
  account_ref,
  topic,
  suggested_queue,
  internal_summary,
  reply_intent,
  fields,
  snippet,
) => ({
  id,
  ticket,
  account_ref,
  topics: topic ? [topic] : [],
  proposal: {
    suggested_queue,
    internal_summary,
    reply_intent,
    account_fact_ids: fields.map((k) => account_ref + '.' + k),
    policy_snippet_ids: snippet ? [snippet] : [],
    risk_flags: [],
    escalation_reason: reply_intent ? null : 'missing',
  },
});
export const fixtures = [
  example(
    'T01',
    'My job ad disappeared after I paid.',
    'AC-1001',
    'posting',
    'Job Posting Support',
    'The posting is unpublished and the charge is settled. The cause is unknown.',
    'check_posting',
    ['posting', 'payment'],
    'SOP-PST-v1#check',
  ),
  example(
    'T02',
    'I was charged twice.',
    'AC-1002',
    'billing',
    'Billing',
    'One transaction is posted and a separate authorization is pending.',
    'explain_authorization',
    ['payment'],
    'SOP-BIL-v1#authorization',
  ),
  example(
    'T03',
    "My former colleague is the only admin and I'm locked out.",
    'AC-1003',
    'access',
    'Account Access',
    'The requester reports a lockout. Identity verification is required.',
    'verify_identity',
    ['admin'],
    'SOP-ACC-v1#verify',
  ),
  example(
    'T04',
    'My job ad disappeared after I paid.',
    'AC-1004',
    null,
    'Manual Review',
    'The account lookup found no record.',
    null,
    [],
  ),
  example(
    'T05',
    'My posting is missing and I may have been charged twice.',
    'AC-1005',
    null,
    'Manual Review',
    'Account lookup timed out. Both issues remain unresolved.',
    null,
    [],
  ),
];
export const samples = fixtures.map(({ id, ticket, account_ref }) => ({ id, ticket, account_ref }));

export function replay(run, use, cases = fixtures) {
  const item = cases.find(
    (c) => c.ticket === run.input.ticket && c.account_ref === run.input.account_ref,
  );
  if (!item) return { error: 'no_fixture' };
  use('lookup_account_status', { run_id: run.id, account_ref: item.account_ref });
  for (const topic of item.topics) use('find_support_policy', { run_id: run.id, topic });
  return { proposal: structuredClone(item.proposal) };
}
