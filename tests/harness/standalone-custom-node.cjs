'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// The exported graph carries its node definition. The receiving host supplies
// only a graph pin, with no model, tool, executable binding or grant.
module.exports = async function checkCustomNode({ runtime, root, cwd, env, cli, relocateBundle,
  withServer, listTools, callTool, rejected }) {
  const scratch = fs.mkdtempSync(path.join(root, 'custom node '));
  const example = path.join(__dirname, '../../docs/harness-studio/examples/custom-node.harness.json');
  const graph = JSON.parse(fs.readFileSync(example));
  const runner = relocateBundle(runtime, scratch, graph, env);
  const delivered = path.join(path.dirname(runner), 'graph.harness.json');
  const policy = path.join(scratch, 'receiver policy.json');
  const host = { ...env, SINUS_HARNESS_POLICY: policy };
  const input = 'release "α"\n{channel}';
  function pin() {
    const sha256 = createHash('sha256').update(fs.readFileSync(delivered)).digest('hex');
    fs.writeFileSync(policy, JSON.stringify({ graph: graph.id, sha256 }));
  }
  function checkRun(run, expected) {
    assert.equal(run.ok, true, JSON.stringify(run));
    assert.equal(run.output, expected);
    assert.deepEqual(run.steps.map(step => step.node), ['input', 'format', 'output']);
    assert.equal(run.steps[1].kind, 'custom.release-note');
    assert.equal(run.tokens, 0);
    assert.ok(run.steps.every(step => step.status === 'ok'));
  }
  const live = (success = true) => JSON.parse(cli(runner, ['run', delivered, '--input', input], cwd, host, success));
  const configure = config => JSON.stringify({ ...graph,
    nodes: graph.nodes.map(node => node.id === 'format' ? { ...node, config } : node) });

  pin();
  const stable = 'Release stable\n' + input;
  checkRun(JSON.parse(cli(runner, ['simulate', delivered, '--input', input], cwd, env)), stable);
  checkRun(live(), stable);
  const invalid = configure({ channel: true });
  await withServer(runner, cwd, host, async request => {
    assert.deepEqual((await listTools(request)).sort(), ['graph.propose', 'harness.describe', 'harness.run']);
    const details = (await callTool(request, 'harness.describe', {})).result.structuredContent;
    assert.deepEqual(details.modelRequirements, []);
    assert.deepEqual(details.permissions.allow, []);
    rejected(await callTool(request, 'node.format', { input }));
    rejected(await callTool(request, 'harness.run', { input, config: { channel: 'override' } }));
    rejected(await callTool(request, 'graph.propose', { candidate: invalid }));
    checkRun((await callTool(request, 'harness.run', { input })).result.structuredContent, stable);
  });

  // Keep the same runner, graph ID and input. Only the owner can change the
  // authored value, and the receiving host must review the new bytes.
  fs.writeFileSync(delivered, configure({ channel: 'preview {channel}' }));
  assert.equal(live(false).ok, false);
  pin();
  checkRun(live(), 'Release preview {channel}\n' + input);

  fs.writeFileSync(delivered, invalid);
  pin();
  const denied = live(false);
  assert.equal(denied.ok, false);
  assert.ok(denied.error);
  assert.ok(!denied.output && !denied.steps?.length, 'Wrongly typed config reached execution');
};
