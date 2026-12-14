import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createApp } from '../server/app.js';
import { configuration } from '../server/transport.js';
import { samples, fixtures } from '../server/fixtures.js';
import { callTool } from '../server/tools.js';

export const offline = { mode: 'offline-fixture' };
export const live = configuration({
  TRIAGE_MODE: 'live-n8n',
  WEBHOOK_SECRET: randomUUID(),
  TOOL_SECRET: randomUUID(),
  N8N_WEBHOOK_URL: 'http://127.0.0.1:5678/webhook/employer-support-triage',
});
export function ticket(n = 1) {
  const { ticket, account_ref } = samples[n - 1];
  return { ticket, account_ref };
}
export function openRun(n = 1) {
  return { id: randomUUID(), input: ticket(n), ledger: [], deadline: Date.now() + 25000 };
}
export function replayed(n = 1) {
  const run = openRun(n);
  callTool(run, 'lookup_account_status', { run_id: run.id, account_ref: run.input.account_ref });
  for (const topic of fixtures[n - 1].topics)
    callTool(run, 'find_support_policy', { run_id: run.id, topic });
  return { run, proposal: structuredClone(fixtures[n - 1].proposal) };
}
export async function api(t, config = offline, options = {}) {
  const app = createApp(config, { log: () => {}, ...options });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    app.locals.dispose();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  return async (path, body, key) => {
    const headers = { 'content-type': 'application/json' };
    if (key) headers['x-tool-key'] = key;
    const response = await fetch(
      base + path,
      body ? { method: 'POST', body: JSON.stringify(body), headers } : {},
    );
    return { status: response.status, ...(await response.json()) };
  };
}
