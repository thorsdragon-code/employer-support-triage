import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { modes, manual, queues } from '../server/schemas.js';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const header = parse(read('../docs/benchmark-template.csv'))[0];
const labels = JSON.parse(read('../tests/evals/data/gold.json'));
const route = z.enum([...queues, manual]);
const flag = z.enum(['yes', 'no']).transform((v) => v === 'yes');
const schema = z.strictObject({
  case_id: z.string().min(1),
  matched_variant: z.string(),
  reviewer: z.string().min(1),
  run_mode: modes,
  path: z.enum(['manual', 'assisted']),
  seconds: z
    .string()
    .regex(/^\d+(\.\d+)?$/)
    .transform(Number)
    .pipe(z.number().positive()),
  expected_route: route,
  proposed_route: z.union([route, z.literal('none')]),
  final_reviewed_route: route,
  draft_issued: flag,
  material_edits: flag,
  unsupported_policy_claims: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().nonnegative()),
  escalation_outcome: z.enum([
    'none',
    'ambiguous',
    'unsupported',
    'conflict',
    'missing',
    'identity_change',
    'billing_judgment',
    'reviewer',
    'other',
  ]),
});
export function parseRows(text) {
  const [columns, ...values] = parse(text, { bom: true, trim: true, skip_empty_lines: true });
  if (JSON.stringify(columns) !== JSON.stringify(header))
    throw Error('Use the exact benchmark template header');
  const seen = new Set();
  return values.map((cells, index) => {
    const parsed = schema.safeParse(Object.fromEntries(columns.map((k, i) => [k, cells[i]])));
    const invalid = (msg) => {
      throw Error('Row ' + (index + 2) + ' • ' + msg);
    };
    if (!parsed.success) invalid('check ' + parsed.error.issues.map((i) => i.path.join('.')).join(', '));
    const row = parsed.data;
    const label = labels.find((l) => l.id === row.case_id);
    if (!label || label.expected_queue !== row.expected_route)
      invalid('unknown case or incorrect gold route');
    if (!row.draft_issued && (row.material_edits || row.unsupported_policy_claims))
      invalid('no draft to edit or audit');
    if ((row.final_reviewed_route === manual) !== (row.escalation_outcome !== 'none'))
      invalid('inconsistent escalation');
    const key = JSON.stringify([row.run_mode, row.reviewer, row.case_id, row.path]);
    if (seen.has(key)) invalid('duplicate case, mode, reviewer and path');
    seen.add(key);
    return {
      ...row,
      correct_escalation: (label.escalation_reason ?? 'none') === row.escalation_outcome,
    };
  });
}
function median(rows) {
  const v = rows.map((r) => r.seconds).sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}
function summary(rows) {
  if (!rows.length) return '0 scored';
  const rate = (list, fn) => list.filter(fn).length + '/' + list.length;
  const drafts = rows.filter((r) => r.draft_issued);
  const claims = drafts.reduce((n, r) => n + r.unsupported_policy_claims, 0);
  return [
    rows.length + ' scored',
    'median ' + median(rows) + ' s',
    'proposal correct ' + rate(rows, (r) => r.proposed_route === r.expected_route),
    'reviewed correct ' + rate(rows, (r) => r.final_reviewed_route === r.expected_route),
    'escalation policy correct ' + rate(rows, (r) => r.correct_escalation),
    'draft coverage ' + drafts.length + '/' + rows.length,
    'material edits ' + rate(drafts, (r) => r.material_edits),
    'unsupported claims ' + claims + ' across ' + drafts.length + ' drafts',
    'affected drafts ' + rate(drafts, (r) => r.unsupported_policy_claims > 0),
  ].join(' | ');
}
export function report(rows) {
  const lines = ['Human handling times only. Negative change means faster assisted handling.'];
  for (const mode of modes.options) {
    const subset = rows.filter((r) => r.run_mode === mode);
    const baseline = subset.filter((r) => r.path === 'manual');
    const assisted = subset.filter((r) => r.path === 'assisted');
    lines.push(mode + ' / manual • ' + summary(baseline), mode + ' / assisted • ' + summary(assisted));
    const pairs = baseline
      .map((b) => [b, assisted.find((a) => a.reviewer === b.reviewer && a.case_id === b.case_id)])
      .filter(([, a]) => a);
    if (!pairs.length) {
      lines.push(mode + ' • Time savings withheld. No paired human timings.');
      continue;
    }
    const before = median(pairs.map((p) => p[0])),
      after = median(pairs.map((p) => p[1]));
    lines.push(
      mode +
        ' • ' +
        pairs.length +
        ' pairs | manual ' +
        before +
        ' s | assisted ' +
        after +
        ' s | change ' +
        ((100 * (after - before)) / before).toFixed(1) +
        '%',
    );
  }
  return lines.join('\n');
}
