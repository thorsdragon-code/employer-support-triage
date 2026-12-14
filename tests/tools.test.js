import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { callTool } from '../server/tools.js';
import { openRun } from './helpers.js';

const lookup = 'lookup_account_status',
  policy = 'find_support_policy';
test('account lookup returns stable typed facts and preserves a separate ledger copy', () => {
  const run = openRun();
  const data = callTool(run, lookup, { run_id: run.id, account_ref: 'AC-1001' });
  assert.deepEqual(
    data.facts.map((f) => f.id),
    ['AC-1001.posting', 'AC-1001.payment', 'AC-1001.admin'],
  );
  data.facts[0].value = 'changed';
  assert.equal(run.ledger[0].facts[0].value, 'unpublished');
});
for (const [ref, outcome] of [
  ['AC-1004', 'absent'],
  ['AC-1005', 'timeout'],
  ['AC-1008', 'unavailable'],
]) {
  test('account source • ' + outcome, () => {
    const run = openRun();
    run.input.account_ref = ref;
    assert.equal(callTool(run, lookup, { run_id: run.id, account_ref: ref }).outcome, outcome);
    assert.equal(run.ledger[0].outcome, outcome);
    assert.equal(run.ledger[0].facts, undefined);
  });
}
test('each known topic returns a versioned policy with an intent, snippet and review triggers', () => {
  const run = openRun();
  for (const topic of ['posting', 'billing', 'access']) {
    const { policy: p } = callTool(run, policy, { run_id: run.id, topic });
    assert.ok(p.snippet_id.startsWith(p.policy_id + '#'));
    assert.match(p.policy_id, /-v1$/);
    assert.ok(p.intent && p.wording && p.triggers.length);
  }
});
for (const [name, field, value] of [
  [lookup, 'account_ref', 'AC-1001'],
  [policy, 'topic', 'posting'],
]) {
  test(name + ' rejects unknown runs, foreign paths, URLs and extra inputs', () => {
    const run = openRun();
    const valid = { run_id: run.id, [field]: value };
    for (const v of ['../record', 'https://example.invalid', 'unknown', '', null]) {
      const attempt = openRun();
      assert.throws(
        () => callTool(attempt, name, { run_id: attempt.id, [field]: v }),
        /invalid_tool_request/,
      );
      assert.deepEqual(attempt.ledger, [{ name, outcome: 'invalid_tool_request' }]);
    }
    assert.throws(() => callTool(run, name, { ...valid, url: 'anything' }), /invalid_tool_request/);
    assert.throws(() => callTool(run, name, { ...valid, run_id: 'bad' }), /invalid_tool_request/);
    assert.throws(() => callTool(run, name, { ...valid, run_id: randomUUID() }), /unknown_run/);
    assert.throws(() => callTool(undefined, name, valid), /unknown_run/);
    assert.throws(() => callTool(run, name, valid, run.deadline), /run_closed/);
    assert.equal(run.ledger.length, 1);
  });
}
test('different account denied and budget capped across tools', () => {
  const run = openRun();
  assert.throws(
    () => callTool(run, lookup, { run_id: run.id, account_ref: 'AC-1002' }),
    /scope_rejected/,
  );
  for (let i = 0; i < 3; i++) callTool(run, policy, { run_id: run.id, topic: 'access' });
  assert.throws(() => callTool(run, policy, { run_id: run.id, topic: 'billing' }), /tool_limit/);
  assert.equal(run.ledger.length, 4);
  assert.equal(run.limitReached, true);
});
