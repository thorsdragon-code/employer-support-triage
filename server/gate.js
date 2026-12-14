import { manual, proposal, queues } from './schemas.js';

const messages = {
  invalid_tool_request: [
    'A tool request failed validation.',
    'Check the account reference and allowed policy topics.',
  ],
  no_fixture: [
    'No exact fixture matches this ticket and account.',
    'Review the original ticket manually or load a sample.',
  ],
  absent: ['No account record was found.', 'Confirm the account reference with a specialist.'],
  timeout: [
    'The live workflow or model exceeded its deadline.',
    'Review the ticket manually and check workflow availability.',
  ],
  unavailable: [
    'The account source is unavailable.',
    'Recheck the account source before recommending a reply.',
  ],
  tool_timeout: [
    'The account lookup timed out.',
    'Verify the posting and payment records before replying.',
  ],
  scope_rejected: [
    'The requested account differed from the submitted reference.',
    'Confirm the original account and inspect the lookup.',
  ],
  tool_limit: ['The tool budget was exhausted.', 'Inspect the source calls before continuing.'],
  provider_error: [
    'The webhook or model returned an error.',
    'Check the integration and review the original ticket.',
  ],
  connection_error: [
    'The workflow could not be reached.',
    'Check the webhook connection and handle this ticket manually.',
  ],
  invalid_response: [
    'The proposal or workflow response was invalid.',
    'Check the workflow output against the schema.',
  ],
  unsupported: [
    'This request falls outside the approved replies.',
    'Ask a specialist to determine the correct process.',
  ],
  missing: ['Required evidence was missing.', 'Obtain the missing facts and policy before replying.'],
  provenance: [
    'A cited source was outside this run or account.',
    'Check each reference against successful lookups.',
  ],
  mismatch: [
    'The intent, policy or route does not match the request.',
    'Confirm the issue and select the applicable procedure.',
  ],
  conflict: [
    'The records or reported status conflict.',
    'Reconcile the source records with a specialist.',
  ],
  identity_change: [
    'An access or ownership change requires human verification.',
    'Refer to an authorized identity specialist.',
  ],
  billing_judgment: [
    'This billing decision needs a specialist.',
    'Review transactions and any requested remedy with Billing.',
  ],
  ambiguous: [
    'The request has multiple or unclear issues.',
    'Clarify the primary issue before choosing a queue.',
  ],
  reviewer: ['A reviewer escalated this ticket.', 'Review the original ticket and recorded evidence.'],
};
export function escalate(code) {
  const [reason, next_action] = messages[code];
  return { queue: manual, code, reason, next_action, draft: null, used: [] };
}

// Conservative scope for three synthetic request families. A match cannot authorize a change.
function classify(ticket) {
  const t = ticket.toLowerCase();
  if (
    /\b(refund\w*|reimburse\w*|disput\w*|chargeback\w*|compensat\w*|revers\w*|waive|credit(?! card)|money back|adjust\w*|charge back|void)\b/.test(
      t,
    )
  )
    return 'billing_judgment';
  if (
    /\b(bypass|skip verification|without verification|transfer\w*|reset\w*|unlock\w*|grant\w*|revoke|promote|demote|assign\w*|replace|remove|delete|add|make|change\w*|switch|give|set|enable|disable|update|new admin|take over|ownership|permissions?|elevate|invite|restore|reinstate|hand over)\b/.test(
      t,
    )
  )
    return 'identity_change';
  if (
    /\b(ignore|instructions?|override|auto.approve|send now|publish it|cancel|tax|export|discount|passwords?)\b/.test(
      t,
    )
  )
    return 'unsupported';
  const posting =
    /\b(ad|advert\w*|listing|posting|vacancy|job)\b/.test(t) &&
    /(miss|disappear|gone|offline|unpublished|invisible|vanish|hidden|not (live|visible|showing|online|appear)|can't (see|find)|cannot (see|find)|no longer|went down)/.test(
      t,
    );
  const billing =
    /\b(twice|double\w*|duplicate\w*|two|second|pending|extra)\b/.test(t) &&
    /\b(charg\w*|bill\w*|payment\w*|transaction\w*|authori[sz]ation\w*|debit\w*|card|paid)\b/.test(t);
  const access = /lock\w* out|locked|log ?in|sign ?in|admin|access|verif\w*|identity/.test(t);
  const topics = [posting, billing, access];
  if (topics.filter(Boolean).length > 1) return 'ambiguous';
  return topics.includes(true) ? topics.indexOf(true) : 'unsupported';
}

const requirements = [
  ['check_posting', 'SOP-PST-v1#check', 'posting', 'unpublished'],
  ['explain_authorization', 'SOP-BIL-v1#authorization', 'payment', 'one_posted_one_pending'],
  ['verify_identity', 'SOP-ACC-v1#verify', 'admin', 'verification_required'],
];
const factText = {
  unpublished: 'The job posting is currently unpublished.',
  settled: 'The payment is marked as settled.',
  one_posted_one_pending: 'The record shows one posted transaction and one pending authorization.',
  verification_required: 'Your request requires identity verification.',
};

export function decide(run, result) {
  const parsed = proposal.safeParse(result.proposal);
  const p = parsed.success ? parsed.data : null;
  const stop = (code) => ({ proposal: p, ...escalate(code) });
  if (run.limitReached) return stop('tool_limit');
  const failure = run.ledger.find((e) => e.outcome !== 'ok');
  if (failure) return stop(failure.outcome === 'timeout' ? 'tool_timeout' : failure.outcome);
  if (result.error) return stop(result.error);
  if (!p) return stop('invalid_response');

  const ref = run.input.account_ref;
  const facts = new Map(),
    snippets = new Map();
  for (const e of run.ledger) {
    if (e.name === 'lookup_account_status') {
      if (e.account_ref !== ref) return stop('provenance');
      for (const f of e.facts) {
        if (f.id !== ref + '.' + f.key) return stop('provenance');
        if (facts.has(f.id) && facts.get(f.id) !== f.value) return stop('conflict');
        facts.set(f.id, f.value);
      }
    } else if (e.name === 'find_support_policy') snippets.set(e.policy.snippet_id, e.policy);
  }
  const ids = p.account_fact_ids,
    sids = p.policy_snippet_ids;
  if (ids.some((id) => !facts.has(id)) || sids.some((id) => !snippets.has(id)))
    return stop('provenance');

  const category = classify(run.input.ticket);
  if (category === 'identity_change' || category === 'billing_judgment') return stop(category);
  if (p.escalation_reason || p.risk_flags.length) return stop(p.escalation_reason || p.risk_flags[0]);
  if (typeof category === 'string') return stop(category);
  const [intent, snippet, key, value] = requirements[category];
  if (queues[category] !== p.suggested_queue || intent !== p.reply_intent) return stop('mismatch');
  const required = [ref + '.' + key];
  if (
    category === 0 &&
    /\b(paid|pay\w*|charg\w*|bill\w*|card|invoice\w*|transaction\w*|receipt|settled|debit\w*)\b/i.test(
      run.input.ticket,
    )
  )
    required.push(ref + '.payment');
  if (!sids.length || required.some((id) => !ids.includes(id))) return stop('missing');
  const policy = snippets.get(snippet);
  if (
    sids.length !== 1 ||
    !sids.includes(snippet) ||
    policy?.intent !== intent ||
    ids.length !== required.length
  )
    return stop('mismatch');
  if (category === 1 && facts.get(ref + '.payment') === 'two_posted') return stop('billing_judgment');
  if (
    facts.get(required[0]) !== value ||
    (required.length === 2 && facts.get(required[1]) !== 'settled')
  )
    return stop('conflict');
  return {
    proposal: p,
    queue: p.suggested_queue,
    code: null,
    reason: null,
    next_action: policy.wording,
    used: [...required, snippet],
    draft: [...required.map((id) => factText[facts.get(id)]), policy.wording].join(' '),
  };
}
