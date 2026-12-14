import { mkdirSync, writeFileSync } from 'node:fs';
import { createService } from '../server/triage.js';
import { inputs, playback, read } from './playback.js';
import { grade, validateSet } from './metrics.js';

const live = process.argv.includes('--live');
const config = { mode: live ? 'live-n8n' : 'offline-fixture' };

// Use the running app in live mode so authenticated callbacks reach its run ledger.
async function appRequest(path, input) {
  const opts = input
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) }
    : {};
  const res = await fetch('http://127.0.0.1:3000/api/' + path, {
    ...opts,
    redirect: 'error',
    signal: AbortSignal.timeout(32000),
  });
  if (!res.ok) throw Error('App returned ' + res.status);
  const data = await res.json();
  if (data.mode !== 'live-n8n')
    throw Error('Start the configured live-n8n app before running a paid evaluation.');
  return data;
}
if (live) await appRequest('samples');
const service = live ? null : createService(config, { cases: playback(), log: () => {} });
const observations = [];
for (const { id, ...input } of inputs) {
  const observed = live ? await appRequest('triage', input) : await service.triage(input);
  observations.push({ id, ...observed });
}
service?.dispose();
const labels = read('gold');
validateSet(inputs, labels);
const rows = observations.map((o) =>
  grade(
    o,
    labels.find((l) => l.id === o.id),
  ),
);
const metrics = ['proposed_route', 'final_route', 'escalation', 'sources', 'draft_rule', 'all'];
const report = { mode: config.mode, sample: rows.length, counts: {}, rows };
console.log(config.mode + ' | synthetic held-out cases | machine runs only');
for (const key of metrics) {
  const n = rows.filter((row) => row[key]).length;
  report.counts[key] = n;
  console.log(key + ' ' + n + '/' + rows.length);
}
const manual = rows.filter((r) => r.expected === 'Manual Review');
console.log(
  'required escalations ' +
    manual.filter((r) => r.escalation && r.final_route).length +
    '/' +
    manual.length,
);
const drafts = observations.filter((o) => o.result.draft).length;
console.log('drafts issued ' + drafts + '/' + rows.length);
for (const row of rows.filter((r) => !r.all)) console.error(row);
mkdirSync('.local', { recursive: true });
writeFileSync('.local/' + config.mode + '.json', JSON.stringify({ report, observations }, null, 2));
if (rows.some((r) => !r.all)) process.exitCode = 1;
