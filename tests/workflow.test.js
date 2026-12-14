import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (file) => readFileSync(file, 'utf8');
const w = JSON.parse(read('workflows/employer-support-triage.json'));
const node = (name) => w.nodes.find((n) => n.name === name);
test('sanitized n8n graph • webhook, agent, chat model, only two tools, response paths', () => {
  assert.equal(w.nodes.length, 7);
  assert.equal(w.active, false);
  assert.ok(!w.pinData && !w.staticData);
  assert.ok(w.nodes.every((n) => !n.credentials && !n.retryOnFail));
  assert.doesNotMatch(JSON.stringify(w), /authorization":|x-tool-key|x-triage-key|sk-[a-z0-9]{12}/i);
  assert.equal(node('Intake').parameters.authentication, 'headerAuth');
  assert.equal(node('Intake').parameters.path, 'employer-support-triage');
  assert.equal(w.connections.Intake.main[0][0].node, 'Propose route');
  assert.equal(node('Propose route').type, '@n8n/n8n-nodes-langchain.agent');
  const options = node('Propose route').parameters.options;
  assert.equal(options.systemMessage, read('prompts/agent-v1.txt').trim());
  assert.equal(options.maxIterations, 4);
  assert.equal(node('Chat model').parameters.options.maxRetries, 0);
  assert.equal(node('Chat model').type, '@n8n/n8n-nodes-langchain.lmChatOpenAi');
  assert.equal(w.connections['Chat model'].ai_languageModel[0][0].node, 'Propose route');
  for (const name of ['lookup_account_status', 'find_support_policy']) {
    const tool = node(name);
    assert.equal(tool.type, 'n8n-nodes-base.httpRequestTool');
    assert.equal(tool.parameters.genericAuthType, 'httpHeaderAuth');
    assert.equal(tool.parameters.url, 'http://app:3000/internal/' + name);
    assert.match(tool.parameters.bodyParameters.parameters[0].value, /Intake.*run_id/);
    assert.equal(w.connections[name].ai_tool[0][0].node, 'Propose route');
  }
  assert.match(JSON.stringify(node('find_support_policy')), /fromAI/);
  assert.doesNotMatch(JSON.stringify(node('lookup_account_status')), /fromAI/);
  assert.deepEqual(
    w.connections['Propose route'].main.map((e) => e[0].node),
    ['Return proposal', 'Return error'],
  );
  for (const name of ['Return proposal', 'Return error'])
    assert.match(node(name).parameters.responseBody, /Intake.*run_id/);
});
