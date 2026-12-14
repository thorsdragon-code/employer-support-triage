import { readFileSync } from 'node:fs';
import { z } from 'zod';

export const version = 'judge-v1';
export const criteria = ['accuracy', 'grounding', 'clarity'];
const prompt = readFileSync(new URL('../../prompts/' + version + '.txt', import.meta.url), 'utf8');
const rating = z.strictObject({
  verdict: z.enum(['pass', 'fail']),
  reason: z.string().trim().min(1).max(400),
  support: z.array(z.string().trim().min(2).max(250)).min(1).max(4),
});
const gradeSchema = z.strictObject({ accuracy: rating, grounding: rating, clarity: rating });

export function fields(observed, label) {
  const { input, ledger, result: r } = observed;
  return {
    ticket: input,
    observed_sources: ledger,
    expected_disposition: {
      queue: label.expected_queue,
      reason: label.escalation_reason,
      draft_allowed: label.draft_allowed,
    },
    assistant_output: {
      proposal: r.proposal,
      queue: r.queue,
      reason: r.reason,
      next_action: r.next_action,
      draft: r.draft,
    },
  };
}
function strings(item) {
  if (typeof item === 'string') return [item];
  if (item && typeof item === 'object') return Object.values(item).flatMap(strings);
  return [];
}
export function parseGrade(raw, evidence) {
  const result = gradeSchema.parse(JSON.parse(raw));
  const excerpts = strings(evidence);
  for (const rating of Object.values(result))
    if (rating.support.some((s) => !excerpts.some((x) => x.includes(s))))
      throw Error('Unmatched support');
  return result;
}
export async function judgeOne(evidence, model, key, send = fetch) {
  const { $schema, ...schema } = z.toJSONSchema(gradeSchema);
  let response;
  try {
    response = await send('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(45000),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model,
        store: false,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: JSON.stringify(evidence) },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'triage_grade', strict: true, schema },
        },
      }),
    });
  } catch {
    return { scores: null, error: 'request_failed' };
  }
  if (!response.ok) return { scores: null, error: 'http_' + response.status };
  try {
    const responseBody = await response.json();
    return { scores: parseGrade(responseBody.choices[0].message.content, evidence), error: null };
  } catch {
    return { scores: null, error: 'invalid_or_unsupported_grade' };
  }
}
export function summarize(rows) {
  const valid = rows.filter((r) => r.scores);
  return {
    sample: rows.length,
    missing: rows.length - valid.length,
    criteria: Object.fromEntries(
      criteria.map((k) => [
        k,
        {
          passed: valid.filter((r) => r.scores[k].verdict === 'pass').length,
          scored: valid.length,
        },
      ]),
    ),
  };
}
