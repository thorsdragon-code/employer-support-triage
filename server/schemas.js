import { z } from 'zod';

export const queues = ['Job Posting Support', 'Billing', 'Account Access'];
export const manual = 'Manual Review';
export const modes = z.enum(['offline-fixture', 'live-n8n']);
export const topics = z.enum(['posting', 'billing', 'access']);
export const accountRef = z.string().regex(/^AC-[0-9]{4}$/);
export const runId = z.uuidv4();
export const intake = z.strictObject({
  ticket: z.string().trim().min(1).max(1500),
  account_ref: accountRef,
});
export const toolRequests = {
  lookup_account_status: z.strictObject({ run_id: runId, account_ref: accountRef }),
  find_support_policy: z.strictObject({ run_id: runId, topic: topics }),
};
export const action = z.strictObject({ decision: z.enum(['approve', 'needs_work', 'escalate']) });
export const intents = z.enum(['check_posting', 'explain_authorization', 'verify_identity']);
export const risks = z.enum([
  'identity_change',
  'billing_judgment',
  'conflict',
  'missing',
  'ambiguous',
  'unsupported',
]);
const distinct = (schema) =>
  z
    .array(schema)
    .max(6)
    .refine((a) => new Set(a).size === a.length);
export const proposal = z
  .strictObject({
    suggested_queue: z.enum([...queues, manual]),
    internal_summary: z.string().trim().min(1).max(280),
    reply_intent: intents.nullable(),
    account_fact_ids: distinct(z.string().regex(/^AC-\d{4}\.(posting|payment|admin)$/)),
    policy_snippet_ids: distinct(z.string().regex(/^SOP-[A-Z]{3}-v\d{1,2}#[a-z_]{1,32}$/)),
    risk_flags: distinct(risks),
    escalation_reason: risks.nullable(),
  })
  .refine((p) =>
    p.suggested_queue === manual
      ? p.escalation_reason !== null && p.reply_intent === null
      : p.escalation_reason === null && p.reply_intent !== null,
  );
export const envelope = z.union([
  z.strictObject({ run_id: runId, proposal: z.string().min(1).max(4096) }),
  z.strictObject({ run_id: runId, error: z.enum(['provider_error', 'timeout']) }),
]);
