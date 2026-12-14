import { toolRequests } from './schemas.js';

// All records are invented. Absence, unavailable service and incomplete fields are distinct.
const accounts = {
  'AC-1001': { posting: 'unpublished', payment: 'settled', admin: 'active' },
  'AC-1002': { posting: 'published', payment: 'one_posted_one_pending', admin: 'active' },
  'AC-1003': { posting: 'published', payment: 'settled', admin: 'verification_required' },
  'AC-1005': 'timeout',
  'AC-1006': { posting: 'unpublished', payment: 'settled', admin: 'active', conflict: true },
  'AC-1007': { posting: 'unpublished', admin: 'active' },
  'AC-1008': 'unavailable',
  'AC-1009': { posting: 'published', payment: 'two_posted', admin: 'active' },
  'AC-1010': { posting: 'published', payment: 'settled', admin: 'active' },
};
const policies = {
  posting: {
    policy_id: 'SOP-PST-v1',
    snippet_id: 'SOP-PST-v1#check',
    intent: 'check_posting',
    triggers: ['Conflicting posting status', 'Missing payment status when payment is mentioned'],
    wording: 'Job Posting Support can check the publication history and explain the next step.',
  },
  billing: {
    policy_id: 'SOP-BIL-v1',
    snippet_id: 'SOP-BIL-v1#authorization',
    intent: 'explain_authorization',
    triggers: ['Two posted charges', 'Refund or dispute decision'],
    wording:
      'A pending authorization is separate from a posted transaction. Billing can review both entries with you.',
  },
  access: {
    policy_id: 'SOP-ACC-v1',
    snippet_id: 'SOP-ACC-v1#verify',
    intent: 'verify_identity',
    triggers: ['Ownership or permission change', 'Verification bypass'],
    wording:
      'Account Access can guide you through identity verification. An authorized specialist must verify access before any change.',
  },
};

export const MAX_CALLS = 4;
export class ToolError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function lookup(ref) {
  const record = accounts[ref];
  if (!record) return { outcome: 'absent', account_ref: ref };
  if (typeof record === 'string') return { outcome: record, account_ref: ref };
  const facts = ['posting', 'payment', 'admin']
    .filter((key) => record[key])
    .map((key) => ({ id: ref + '.' + key, key, value: record[key] }));
  if (record.conflict) facts.push({ id: ref + '.posting', key: 'posting', value: 'published' });
  return { outcome: 'ok', account_ref: ref, facts };
}

// Shared by authenticated HTTP callbacks and the offline replay. The caller cannot submit facts.
export function callTool(run, name, body, now = Date.now()) {
  const schema = Object.hasOwn(toolRequests, name) && toolRequests[name];
  const valid = schema && schema.safeParse(body).success;
  if (!schema || (!valid && (!run || body?.run_id !== run.id)))
    throw new ToolError(400, 'invalid_tool_request');
  if (!run || run.id !== body.run_id) throw new ToolError(404, 'unknown_run');
  if (run.closed || now >= run.deadline) throw new ToolError(409, 'run_closed');
  if (run.ledger.length >= MAX_CALLS) {
    run.limitReached = true;
    throw new ToolError(429, 'tool_limit');
  }
  if (!valid) {
    run.ledger.push({ name, outcome: 'invalid_tool_request' });
    throw new ToolError(400, 'invalid_tool_request');
  }
  const scoped = name === 'lookup_account_status';
  const result = scoped
    ? body.account_ref === run.input.account_ref
      ? lookup(body.account_ref)
      : { outcome: 'scope_rejected' }
    : { outcome: 'ok', topic: body.topic, policy: { ...policies[body.topic] } };
  run.ledger.push({ name, ...result });
  if (result.outcome === 'scope_rejected') throw new ToolError(403, 'scope_rejected');
  return structuredClone(result);
}
