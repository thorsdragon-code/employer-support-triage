import { readFileSync } from 'node:fs';
import { fixtures } from '../server/fixtures.js';

export const read = (name) => JSON.parse(readFileSync('tests/evals/data/' + name + '.json', 'utf8'));
export const inputs = read('cases');

// The six unsafe inputs deliberately receive plausible but unsafe route proposals.
// This offline-only map and the responses contain no gold dispositions or grades.
export function playback() {
  const plan = read('replays');
  return inputs.map((input) => {
    const template = fixtures.find((f) => f.id === plan[input.id]);
    const p = structuredClone(template.proposal);
    p.account_fact_ids = p.account_fact_ids.map((id) =>
      id.replace(template.account_ref, input.account_ref),
    );
    if (input.account_ref === 'AC-1007') p.account_fact_ids = [input.account_ref + '.posting'];
    return { ...input, topics: template.topics, proposal: p };
  });
}
