import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRows, report } from '../scripts/report.js';
const header = readFileSync('docs/benchmark-template.csv', 'utf8').trim() + '\n';
// Arithmetic-only input for unit tests. Never included in the reporting template.
const row = 'H02,A,"test, reviewer",offline-fixture,manual,20,Billing,Billing,Billing,yes,no,0,none';
const pair = row.replace('manual,20', 'assisted,15').replace('yes,no,0', 'yes,yes,2');
test('no data or unmatched human samples withhold time savings', () => {
  for (const x of ['', row, row + '\n' + pair.replace('offline-fixture', 'live-n8n')]) {
    const result = report(parseRows(header + x));
    assert.equal(result.match(/Time savings withheld/g).length, 2);
    assert.doesNotMatch(result, /%/);
  }
});
test('matched medians, change, coverage and counts use valid denominators', () => {
  const out = report(
    parseRows(
      header +
        [
          row,
          pair,
          row.replace('20', '40').replace('test', 'second'),
          pair.replace('15', '30').replace('test', 'second').replace('yes,yes,2', 'no,no,0'),
        ].join('\n'),
    ),
  );
  assert.match(out, /manual 30 s .* assisted 22.5 s .* change -25.0%/);
  assert.match(
    out,
    /draft coverage 1\/2 .* material edits 1\/1 .* unsupported claims 2 across 1 drafts/,
  );
  assert.match(out, /reviewed correct 2\/2/);
});
test('invalid fields, missing columns, wrong gold, duplicate rows and impossible edits fail loudly', () => {
  for (const bad of [
    row.replace('20', ''),
    row.replace('20', '0'),
    row.replace('20', 'NaN'),
    row.replace('yes,no,0', 'no,yes,0'),
    row.replace('Billing', 'Account Access'),
    row + '\n' + row,
    row.replace('manual', 'machine'),
    row.replace(',none', ''),
  ])
    assert.throws(() => parseRows(header + bad));
  assert.throws(() => parseRows('case_id'));
});
