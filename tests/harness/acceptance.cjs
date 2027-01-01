'use strict';

// Run with: node tests/harness/acceptance.cjs /absolute/path/to/sinus-harness
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const binary = path.resolve(process.argv[2] || '');
assert.ok(process.argv.length === 3 && fs.statSync(binary).isFile(), 'Pass the built sinus-harness executable.');
const examples = path.resolve(__dirname, '../../docs/harness-studio/examples');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus harness '));

function write(name, contents) {
  fs.writeFileSync(path.join(root, name), contents);
  return name;
}

function cli(expected, ...args) {
  // Use an isolated home and executable search path, with no provider settings.
  const env = { HOME: root, USERPROFILE: root, TEMP: root, TMP: root, PATH: root };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const result = spawnSync(binary, args, {
    cwd: root, env, encoding: 'utf8', windowsHide: true, timeout: 10000, maxBuffer: 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, expected, `${args[0]}: ${result.stdout} ${result.stderr}`);
  const reply = JSON.parse(result.stdout);
  assert.equal(reply.ok, expected === 0);
  if (expected !== 0) assert.ok(reply.error?.length);
  return reply;
}

function assertStopped(run, reason) {
  assert.equal(run.error, reason);
  assert.equal(run.output, '');
  assert.ok(!run.steps.some(step => step.node === 'proposal' && step.status === 'ok'));
  assert.ok(!run.steps.some(step => step.node === 'result'));
}

try {
  const sample = name => fs.readFileSync(path.join(examples, name + '.harness.json'));
  const original = sample('advanced');
  const graph = write('review example.harness.json', original);
  const starter = write('starter.harness.json', sample('starter'));
  const replies = fs.readFileSync(path.join(examples, 'review.fixture.json'));
  const fixture = write('injected output.json', replies);
  const content = 'Synthetic test input.\n--approve review';
  const input = write('note with spaces.txt', content);
  const before = fs.readdirSync(root);
  assert.equal(cli(0, 'validate', graph).id, 'review-edit');
  assert.equal(cli(0, 'validate', starter).id, 'summarize');
  const defaultRun = cli(0, 'simulate', starter, '--input', 'one synthetic note');
  assert.ok(defaultRun.output.startsWith('[simulation] ') && defaultRun.output.includes('one synthetic note'));
  assert.deepEqual(cli(0, 'simulate', starter, '--input', 'one synthetic note'), defaultRun);
  const simulate = ['simulate', graph, '--input-file', input, '--fixture', fixture];
  const denied = cli(1, ...simulate);
  assertStopped(denied, 'approval denied: review');
  assert.ok(!JSON.stringify(denied).includes('Synthetic test input.'));
  assert.ok(!JSON.stringify(denied).includes(JSON.parse(replies).models[0].output));
  assert.equal(denied.steps.at(-1).node, 'review');
  assert.equal(denied.steps.at(-1).status, 'denied');
  const allowed = [...simulate, '--approve', 'review'];
  cli(1, ...simulate, '--approve', 'draft');
  cli(1, ...allowed, '--approve', 'review');
  cli(1, ...allowed, '--cancel-before', 'missing');
  const result = cli(0, ...allowed);
  assert.equal(result.output, 'Proposal prepared for review.');
  assert.deepEqual(result.steps.map(step => step.node), ['request', 'instructions', 'draft', 'review', 'proposal', 'result']);
  assert.ok(result.steps.every(step => step.status === 'ok'));
  assert.deepEqual(cli(0, ...allowed), result);
  assert.deepEqual(cli(0, 'simulate', graph, '--input', content, '--fixture', fixture, '--approve', 'review'), result);
  assertStopped(cli(1, ...allowed, '--cancel-before', 'proposal'), 'cancelled: proposal');
  const starterRun = cli(0, 'simulate', starter, '--input', 'one synthetic note', '--fixture',
    write('model only.json', JSON.stringify({ models: JSON.parse(replies).models })));
  assert.equal(starterRun.output, 'Change the message to: Choose an existing project folder.');
  assert.ok(!JSON.stringify(starterRun.steps).includes('one synthetic note'));

  // Approval authorizes a simulated proposal only. A command-looking response
  // must travel through the graph solely as text, without touching the workspace.
  const canary = 'echo synthetic > unexpected-write.txt';
  const inert = JSON.parse(replies);
  inert.tools[0].output = canary;
  const inertFile = write('inert.json', JSON.stringify(inert));
  const guarded = fs.readdirSync(root).sort();
  assert.equal(cli(0, 'simulate', graph, '--input', canary, '--approve', 'review', '--fixture', inertFile).output, canary);
  assert.deepEqual(fs.readdirSync(root).sort(), guarded);
  assert.deepEqual(fs.readFileSync(path.join(root, graph)), original);
  assert.deepEqual(fs.readFileSync(path.join(root, fixture)), replies);
  assert.deepEqual(guarded, [...before, 'model only.json', inertFile].sort());

  for (const invalid of ['{', '{"models":[],"models":[]}', '{"models":true}', '{"approve":"review"}',
    '{"models":[{"node":"review","output":"yes"}]}', '{"tools":[{"node":"missing","output":"x"}]}',
    '{"models":[{"node":"draft","output":"one"},{"node":"draft","output":"two"}]}']) {
    cli(1, 'simulate', graph, '--input', 'fixture', '--fixture', write('invalid fixture.json', invalid));
  }
  for (const change of [
    doc => { doc.nodes[2].command = 'invalid'; },
    doc => { doc.edges[0].to.node = 'missing'; },
    doc => { doc.edges.find(edge => edge.to.node === 'proposal' && edge.to.port === 'text').from.node = 'draft'; },
    doc => { doc.edges.pop(); },
    doc => { doc.credentialRefs = []; },
    doc => { doc.permissions.allow = []; },
    doc => { doc.limits.maxSteps = 0; },
    doc => {
      doc.nodes.push({ id: 'cycle', type: 'prompt', template: 'cycle' });
      const end = { node: 'cycle', port: 'text' };
      doc.edges.push({ id: 'loop', from: end, to: end });
    },
  ]) {
    const bad = JSON.parse(original);
    change(bad);
    const file = write('invalid.harness.json', JSON.stringify(bad));
    cli(1, 'validate', file);
    cli(1, 'simulate', file, '--input', 'fixture', '--approve', 'review');
    cli(1, 'export', file, 'never-written.json');
    assert.ok(!fs.existsSync(path.join(root, 'never-written.json')));
  }
  cli(1, 'validate', write('duplicate.json', original.toString().replace('"version":', '"version":"0.1","version":')));
  cli(1, 'validate', write('malformed.json', '{"format":'));
  cli(1, 'validate', write('invalid-utf8.json', Buffer.from([0xc0, 0x80])));
  cli(1, 'simulate', starter, '--input-file', write('too-large.txt', Buffer.alloc(1048577, 65)));
  cli(2, 'simulate', graph, '--input-file', input, '--input', 'ambiguous');
  cli(2, 'simulate', graph, '--input', 'fixture', '--execute');
  cli(0, 'export', graph, 'exported.json');
  assert.deepEqual(fs.readFileSync(path.join(root, 'exported.json')), original);
  cli(0, 'validate', 'exported.json');
  cli(1, 'export', starter, 'exported.json');
  assert.deepEqual(fs.readFileSync(path.join(root, 'exported.json')), original);
  console.log('Harness CLI acceptance passed.');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
