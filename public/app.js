const el = (id) => document.getElementById(id);
const put = (parent, tag, text, className = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  parent.append(node);
  return node;
};
const readable = (value) => value.replaceAll('_', ' ');
const modes = { 'offline-fixture': 'Offline fixture', 'live-n8n': 'Live n8n' };
const labels = [
  'Missing paid ad',
  'Possible double charge',
  'Admin lockout',
  'Account missing',
  'Lookup timeout',
];
let samples = [],
  current,
  mode;

async function api(path, data) {
  const response = await fetch(
    path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (response.status === 404 || response.status === 409)
    throw Error('Review unavailable or expired. Run triage again.');
  if (!response.ok) throw Error('Check the ticket and account reference, then try again.');
  return response.json();
}
function failure(error) {
  el('error').textContent =
    error instanceof TypeError
      ? 'Cannot reach the local app. Check the server and reload.'
      : error.message;
  el('notice').textContent = '';
}
function reset() {
  current = null;
  el('details').hidden = true;
  el('empty').hidden = false;
  el('trace').textContent = 'Run a ticket to see tool outcomes.';
  el('status').textContent = 'Ready to run';
  el('status').className = 'badge';
  for (const key of ['elapsed', 'notice', 'error']) el(key).textContent = '';
}
function load() {
  reset();
  const item = samples.find((c) => c.id === el('sample').value);
  el('ticket').value = item?.ticket || '';
  el('account').value = item?.account_ref || '';
}
el('sample').onchange = load;
for (const id of ['account', 'ticket'])
  el(id).oninput = () => {
    reset();
    el('sample').value =
      samples.find((s) => s.ticket === el('ticket').value && s.account_ref === el('account').value)
        ?.id || '';
  };

function show(item) {
  current = item;
  const { result: r, review, ledger, input } = item;
  const manual = !!review.code;
  const status = {
    awaiting_review: 'Awaiting review',
    manual_review: 'Manual review',
    approved: 'Approved locally',
    escalated: 'Escalated',
    needs_work: 'Needs work',
  }[review.status];
  el('status').textContent = status;
  el('status').className = 'badge ' + (manual ? 'warning' : review.status === 'approved' ? 'good' : '');
  el('empty').hidden = true;
  el('details').hidden = false;
  for (const key of ['disposition', 'notes', 'sources', 'trace', 'reply']) el(key).replaceChildren();
  put(el('disposition'), 'div', manual ? 'Disposition' : 'Proposed queue', 'eyebrow');
  put(el('disposition'), 'div', review.queue, 'queue');
  if (manual) {
    put(el('disposition'), 'p', review.reason || r.reason, 'reason');
    put(el('disposition'), 'p', 'Next step • ' + (review.next_action || r.next_action));
    if (r.proposal && r.proposal.suggested_queue !== 'Manual Review')
      put(el('notes'), 'small', 'Original proposal • ' + r.proposal.suggested_queue);
  }
  if (r.proposal) {
    put(
      el('notes'),
      'strong',
      'Internal summary · ' + (mode === 'offline-fixture' ? 'scripted' : 'model generated'),
    );
    put(el('notes'), 'p', r.proposal.internal_summary);
  }
  el('notes').hidden = !r.proposal;
  el('elapsed').textContent = item.workflow_ms + ' ms workflow';
  function trace(text, outcome) {
    const row = put(el('trace'), 'div', '', 'trace-row');
    put(row, 'span', text);
    put(row, 'strong', outcome, ['ok', 'passed', 'validated'].includes(outcome) ? 'success' : '');
  }
  trace(modes[item.mode], 'validated');
  for (const entry of ledger) {
    trace(
      entry.name === 'lookup_account_status'
        ? 'Account lookup'
        : 'Policy lookup' + (entry.topic ? ' · ' + entry.topic : ''),
      readable(entry.outcome),
    );
    if (entry.outcome !== 'ok') continue;
    const source = (id, text) => {
      const row = put(el('sources'), 'div', '', 'source');
      put(row, 'code', id);
      put(row, 'span', text);
    };
    for (const f of entry.facts || []) {
      if (!r.code && !r.used.includes(f.id)) continue;
      source(f.id, readable(f.value));
    }
    if (entry.policy) {
      const pol = entry.policy;
      source(pol.snippet_id, readable(pol.intent));
      const more = put(el('sources'), 'details', '');
      put(more, 'summary', 'Approved wording and review triggers');
      put(more, 'p', pol.wording);
      put(more, 'p', 'Review triggers • ' + pol.triggers.join(' / '));
    }
  }
  if (!el('sources').children.length) put(el('sources'), 'p', 'No usable source records returned.');
  trace('Evidence gate', r.code ? readable(r.code) : 'passed');
  if (review.status !== 'awaiting_review' && review.status !== 'manual_review')
    trace('Local decision', status);
  put(el('reply'), 'h3', manual ? 'Draft withheld' : 'Prepared reply');
  if (!manual) put(el('reply'), 'p', r.draft, 'draft');
  el('actions').hidden = !['manual_review', 'awaiting_review'].includes(review.status);
  for (const b of el('actions').children) b.hidden = manual && b.dataset.decision !== 'escalate';
  el('original').textContent = input.ticket + ' • ' + input.account_ref + ' • ' + item.run_id;
  el('notice').textContent = review.queue + ' • ' + status;
  el('review-title').focus({ preventScroll: true });
  if (window.matchMedia('(max-width: 800px)').matches)
    el('review-title').scrollIntoView({ block: 'start' });
}
function busy(working) {
  el('fields').disabled = working;
  el('actions').inert = working;
  el('review-title').parentElement.parentElement.setAttribute('aria-busy', String(working));
}
el('intake').onsubmit = async (event) => {
  event.preventDefault();
  reset();
  busy(true);
  el('status').textContent = 'Running…';
  el('trace').textContent =
    mode === 'live-n8n' ? 'Waiting for n8n. Deadline is 25 seconds.' : 'Replaying fixture…';
  el('notice').textContent = el('trace').textContent;
  try {
    show(await api('/api/triage', { ticket: el('ticket').value, account_ref: el('account').value }));
  } catch (e) {
    reset();
    failure(e);
  } finally {
    busy(false);
  }
};
el('actions').onclick = async (event) => {
  const decision = event.target.dataset.decision;
  if (!decision || !current) return;
  busy(true);
  el('error').textContent = '';
  try {
    show(await api('/api/runs/' + current.run_id + '/review', { decision }));
  } catch (e) {
    failure(e);
  } finally {
    busy(false);
  }
};
api('/api/samples')
  .then((data) => {
    samples = data.samples;
    mode = data.mode;
    el('mode').textContent = modes[mode] + ' mode';
    el('context').textContent =
      mode === 'offline-fixture'
        ? 'Exact samples replay scripted proposals. Other tickets go to Manual Review.'
        : 'n8n uses an OpenAI model. Submit synthetic examples only. A reviewer decides every case.';
    samples.forEach((s, i) =>
      el('sample').add(new Option(s.id + '  ·  ' + (labels[i] || 'Practice case'), s.id)),
    );
    el('sample').value = 'T01';
    el('fields').disabled = false;
    load();
  })
  .catch(failure);
