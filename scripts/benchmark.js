import { readFileSync } from 'node:fs';
import { parseRows, report } from './report.js';

try {
  const text = readFileSync(process.argv[2] || 'docs/benchmark-template.csv', 'utf8');
  console.log(report(parseRows(text)));
} catch (error) {
  console.error('Report withheld. ' + error.message);
  process.exitCode = 1;
}
