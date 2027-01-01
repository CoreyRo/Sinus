'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Exercise a relocated export of the authored example with a private policy.
// There is no executable, model, credential or workspace binding in this fixture.
module.exports = async function checkTemplate({ runtime, root, cwd, env, cli, relocateBundle,
  withServer, listTools, callTool, rejected }) {
  const scratch = fs.mkdtempSync(path.join(root, 'template acceptance '));
  const graph = JSON.parse(fs.readFileSync(path.join(__dirname, '../../docs/harness-studio/examples/template.harness.json')));
  const runner = relocateBundle(runtime, scratch, graph, env);
  const delivered = path.join(path.dirname(runner), 'graph.harness.json');
  const policyPath = path.join(scratch, 'private policy.json');
  const host = { ...env, SINUS_HARNESS_POLICY: policyPath };
  const capability = 'tool.title';
  const approval = { node: 'review', tool: 'headline', capability, text: 'release' };
  const grants = [capability];
  function exercise(policy, check) {
    const sha256 = createHash('sha256').update(fs.readFileSync(delivered)).digest('hex');
    fs.writeFileSync(policyPath, JSON.stringify({ graph: graph.id, sha256, grants, approvals: [approval], ...policy }));
    return withServer(runner, cwd, host, check);
  }
  const methods = ['node.headline', 'harness.run'];
  async function denied(request, input) {
    for (const name of methods) {
      const reply = await callTool(request, name, { input });
      rejected(reply);
      assert.ok(!reply.result?.structuredContent?.output);
    }
  }
  async function rendered(request, input, expected) {
    for (const name of methods) {
      const reply = await callTool(request, name, { input });
      assert.equal(reply.result?.structuredContent?.ok, true);
      assert.equal(reply.result.structuredContent.output, expected);
    }
  }

  await exercise({}, async request => {
    assert.ok((await listTools(request)).includes('node.headline'));
    await rendered(request, 'release', 'Release notes for RELEASE');
    await denied(request, 'release ');
    await denied(request, 'RELEASE');
    rejected(await callTool(request, 'node.headline', { input: 'release', approved: true }));
  });
  for (const policy of [
    { grants: [] }, { grants: ['tool.*'] }, { sha256: '0'.repeat(64) },
    { bindings: [{ id: 'shadow', kind: 'custom.call', node: 'headline', capability }] },
  ]) {
    await exercise(policy, async request => {
      assert.ok(!(await listTools(request)).includes('node.headline'));
      await denied(request, 'release');
    });
  }
  await exercise({ approvals: [] }, request => denied(request, 'release'));
  for (const change of [{ node: 'elsewhere' }, { tool: 'other' }, { capability: 'tool.other' }]) {
    await exercise({ approvals: [{ ...approval, ...change }] }, request => denied(request, 'release'));
  }

  // Restore the exact valid approval before revising only the graph bytes.
  await exercise({}, request => rendered(request, 'release', 'Release notes for RELEASE'));
  const authored = graph.tools[0];
  for (const patch of [
    { template: 'missing' }, { template: '{input}{input}' }, { transform: 'shell' }, { binding: 'shadow' },
  ]) {
    fs.writeFileSync(delivered, JSON.stringify({ ...graph, tools: [{ ...authored, ...patch }] }));
    cli(runtime, ['validate', delivered], cwd, env, false);
  }

  const data = '雪\n"quote"\\{input} ${secret}';
  const updated = { ...authored, template: '{"note":"{input}"}', transform: 'json' };
  fs.writeFileSync(delivered, JSON.stringify({ ...graph, tools: [updated] }));
  // Even this valid revision retains the graph ID but loses its prior grant.
  await withServer(runner, cwd, host, async request => {
    assert.ok(!(await listTools(request)).includes('node.headline'));
    await denied(request, 'release');
  });
  const approvals = [data, '"'.repeat(2100), 'x'.repeat(65537)].map(text => ({ ...approval, text }));
  await exercise({ approvals }, async request => {
    await rendered(request, data, JSON.stringify({ note: data }));
    await denied(request, approvals[1].text); // Escaping exceeds the remaining graph allowance.
    await denied(request, approvals[2].text);
  });

  // Approval always covers the original input, before the graph transforms it.
  const exact = '  ÄBc{input}  ';
  for (const [transform, output] of [
    [undefined, exact], ['trim', 'ÄBc{input}'], ['lower', '  Äbc{input}  '],
  ]) {
    const tool = { ...authored, template: '<{input}>', transform };
    fs.writeFileSync(delivered, JSON.stringify({ ...graph, tools: [tool] }));
    await exercise({ approvals: [{ ...approval, text: exact }] }, async request => {
      await rendered(request, exact, '<' + output + '>');
      await denied(request, exact.trim());
    });
  }
};
