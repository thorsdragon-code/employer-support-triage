import { readFileSync, writeFileSync } from 'node:fs';
import { version, fields, judgeOne, summarize } from '../tests/evals/grader.js';
import { modes } from '../server/schemas.js';

if (process.argv[2] !== '--paid') {
  console.log('Skipped. Opt in with --paid and a run mode. No judge calls made.');
} else {
  const mode = modes.parse(process.argv[3]);
  const model = process.env.JUDGE_MODEL?.trim();
  const key = process.env.JUDGE_API_KEY?.trim();
  if (!key || !model) throw Error('Set JUDGE_API_KEY and JUDGE_MODEL explicitly.');
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const data = read('.local/' + mode + '.json');
  const cases = read('tests/evals/data/cases.json');
  const labels = read('tests/evals/data/gold.json');
  if (
    data.report.mode !== mode ||
    data.observations.length !== cases.length ||
    cases.some(
      (c) =>
        !data.observations.some(
          (o) =>
            o.id === c.id &&
            o.mode === mode &&
            o.input.ticket === c.ticket &&
            o.input.account_ref === c.account_ref,
        ),
    )
  )
    throw Error('Rerun the synthetic evaluation.');
  const rows = [];
  const file = '.local/judge-' + mode + '-' + Date.now() + '.json';
  for (const o of data.observations) {
    const evidence = fields(
      o,
      labels.find((l) => l.id === o.id),
    );
    const result = await judgeOne(evidence, model, key);
    rows.push({ id: o.id, ...result });
    console.log(o.id, result.error ?? 'scored');
    writeFileSync(
      file,
      JSON.stringify({ grader: version, model, mode, ...summarize(rows), rows }, null, 2),
    );
  }
  console.log(file, summarize(rows));
  if (rows.some((r) => r.error)) process.exitCode = 1;
}
