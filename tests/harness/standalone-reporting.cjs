'use strict';

// Pass a standalone runner and Sinus built for the same platform. Both processes
// see an isolated profile with one synthetic, widget-scoped owner grant.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');

const [runnerPath, sinusPath] = process.argv.slice(2);
assert.ok(runnerPath && sinusPath, 'Pass sinus-harness and Sinus executable paths');
const runner = fs.realpathSync(runnerPath);
const sinus = fs.realpathSync(sinusPath);
async function main() {
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-report-test-'));
try {
  const token = '11111111-1111-4111-8111-111111111111';
  const env = {
    HOME: root, USERPROFILE: root, LOCALAPPDATA: root, XDG_DATA_HOME: root,
    TEMP: root, TMP: root, TMPDIR: root, PATH: '', SINUS_CENTER_TOKEN: token,
    SINUS_HARNESS_POLICY: path.join(root, 'policy.json'),
  };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const programData = process.platform === 'win32' ? 'Pulse' : 'pulse';
  const base = path.join(root, programData, 'command-centers', 'global');
  fs.mkdirSync(base, { recursive: true });
  // BLAKE3("development") and BLAKE3(the synthetic token above).
  const store = path.join(base, 'b8eef6c9cd9cd579c164482cc01041d778aebd650b88c57aba77d99e94b32c8e.json');
  const center = {
    id: 'development', title: 'Synthetic dashboard', revision: 1,
    widgets: [{ id: 'reports', kind: 'kanban', lanes: ['in_flight', 'done', 'needs_attention'] }],
    grants: [{ widget_id: 'reports', digest: 'fd807bc5d9fb3e88cd3bc91635581fd6012c007609399a6d4e6614e6c83a0779' }],
  };
  fs.writeFileSync(store, JSON.stringify({ version: 1, center }));
  const graph = path.join(root, 'workflow.json');
  const raw = JSON.stringify({
    format: 'sinus.harness', version: '0.1', id: 'synthetic', title: 'Synthetic',
    modelRequirements: [], limits: { maxSteps: 8, maxTokens: 32, timeoutSeconds: 10 },
    nodes: [{ id: 'input', type: 'input' }, { id: 'output', type: 'output' }],
    edges: [{ id: 'result', from: { node: 'input', port: 'text' }, to: { node: 'output', port: 'text' } }],
  });
  fs.writeFileSync(graph, raw);
  const sha256 = createHash('sha256').update(raw).digest('hex');
  fs.writeFileSync(env.SINUS_HARNESS_POLICY, JSON.stringify({ graph: 'synthetic', sha256 }));
  const profile = path.join(root, 'destination.json');
  const target = { program: sinus, sha256, project: '', dashboard: 'development', widget: 'reports' };
  fs.writeFileSync(profile, JSON.stringify(target));
  function invoke(program, args, options = {}) {
    const result = spawnSync(program, args, { env, cwd: root, encoding: 'utf8', timeout: 30000, windowsHide: true, ...options });
    assert.ifError(result.error);
    return result;
  }
  const read = invoke(sinus, ['--command-center', 'widget.read', '--stdin'], { input: JSON.stringify({ widget: 'reports' }) });
  assert.equal(read.status, 0, read.stdout + read.stderr);
  assert.equal(JSON.parse(read.stdout).data.id, 'reports');
  const snapshot = () => JSON.parse(fs.readFileSync(store, 'utf8'));
  const privateText = 'SYNTHETIC_PRIVATE_OUTPUT';
  const command = ['run', graph, '--input', privateText];
  const direct = invoke(runner, command);
  assert.equal(direct.status, 0, direct.stdout + direct.stderr);
  assert.equal(snapshot().center.revision, 1);
  const completed = invoke(runner, ['--report-to', profile, ...command]);
  assert.equal(completed.status, 0, completed.stdout + completed.stderr);
  assert.equal(completed.stderr, '');
  assert.equal(JSON.parse(completed.stdout).output, privateText);
  let saved = snapshot();
  assert.equal(saved.center.revision, 3);
  assert.equal(saved.center.widgets[0].cards.length, 1);
  assert.equal(saved.center.widgets[0].cards[0].lane, 'done');
  assert.equal(saved.center.widgets[0].cards[0].content, 'Completed · 2 traced steps');
  assert.ok(saved.history.some(item => item.widgets[0].cards.some(card => card.lane === 'in_flight')));
  assert.ok(!JSON.stringify(saved).includes(privateText));
  assert.ok(!JSON.stringify(saved).includes(token));

  fs.unlinkSync(env.SINUS_HARNESS_POLICY);
  const blocked = invoke(runner, ['--report-to', profile, ...command]);
  assert.equal(blocked.status, 1);
  saved = snapshot();
  assert.equal(saved.center.widgets[0].cards.length, 2);
  assert.equal(saved.center.widgets[0].cards[1].lane, 'needs_attention');
  assert.equal(saved.center.widgets[0].cards[1].content, 'Blocked · 0 traced steps');
  fs.writeFileSync(env.SINUS_HARNESS_POLICY, JSON.stringify({ graph: 'synthetic', sha256 }));
  const call = (method, params, id) => JSON.stringify({ jsonrpc: '2.0', id, method, params });
  const frames = [
    call('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'fixture', version: '1' } }, 1),
    call('notifications/initialized', {}),
    call('tools/call', { name: 'harness.run', arguments: { input: privateText } }, 2),
  ].join('\n') + '\n';
  const bundled = path.join(root, 'exported');
  assert.equal(invoke(runner, ['bundle', graph, bundled]).status, 0);
  const entry = path.join(bundled, process.platform === 'win32' ? 'sinus-harness.exe' : 'sinus-harness');
  const mcp = invoke(entry, ['--report-to', profile], { input: frames });
  assert.equal(mcp.status, 0, mcp.stderr + mcp.stdout);
  assert.equal(mcp.stderr, '');
  const replies = mcp.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line));
  assert.equal(replies.find(item => item.id === 2)?.result.structuredContent.output, privateText);
  assert.equal(snapshot().center.widgets[0].cards.length, 3);
  assert.equal(snapshot().center.widgets[0].cards[2].lane, 'done');
  const session = fs.mkdtempSync(path.join(root, 'session-'));
  for (const args of [
    ['session-run', graph, '--session-dir', session, '--input', privateText],
    ['session-resume', graph, '--session-dir', session],
  ]) {
    const attempt = invoke(runner, ['--report-to', profile, ...args]);
    assert.equal(attempt.status, 0, attempt.stdout + attempt.stderr);
    assert.equal(attempt.stderr, '');
  }
  assert.equal(snapshot().center.widgets[0].cards.length, 5);
  verifyAgent(root, env, target, invoke, snapshot);
  assert.equal(snapshot().center.widgets[0].cards.length, 6);
  const revision = snapshot().center.revision;
  const denied = invoke(runner, ['--report-to', profile, ...command], { env: { ...env, SINUS_CENTER_TOKEN: 'invalid' } });
  assert.match(denied.stderr, /not acknowledged/);
  assert.equal(snapshot().center.revision, revision);
  fs.writeFileSync(profile, JSON.stringify({ ...target, sha256: 'wrong' }));
  assert.equal(invoke(runner, ['--report-to', profile, ...command]).status, 2);
  assert.equal(snapshot().center.revision, revision);
  await verifyLeases(root, env, target, invoke, snapshot);
  console.log('Standalone runner and Sinus CLI verified model-backed agent reporting, privacy, denied grants and graph pinning.');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
}

function verifyAgent(root, env, target, invoke, snapshot) {
  const raw = fs.readFileSync(path.join(__dirname, '../../docs/harness-studio/examples/starter.harness.json'));
  const graph = JSON.parse(raw);
  const sha256 = createHash('sha256').update(raw).digest('hex');
  const registered = path.join(root, sha256 + '.harness.json');
  const profile = path.join(root, 'agent destination.json');
  const policy = path.join(root, 'agent policy.json');
  const adapter = path.join(root, 'local writer.cjs');
  const receipt = path.join(root, 'writer request.json');
  fs.writeFileSync(registered, raw);
  fs.writeFileSync(profile, JSON.stringify({ ...target, sha256 }));
  fs.writeFileSync(adapter, [
    "const fs = require('node:fs');",
    "const prompt = fs.readFileSync(0, 'utf8');",
    "if (process.env.SINUS_CENTER_TOKEN || process.env.SINUS_HARNESS_POLICY) process.exit(1);",
    "fs.writeFileSync(process.argv[2], JSON.stringify(prompt), {flag: 'wx'});",
    "process.stdout.write('PRIVATE_MODEL_REPLY: ' + prompt.slice(prompt.indexOf('\\n') + 1).toUpperCase());",
  ].join('\n'));
  fs.writeFileSync(policy, JSON.stringify({ graph: graph.id, sha256, models: [{
    role: 'writer', executable: process.execPath, cwd: root, args: [adapter, receipt],
    capabilities: ['text-generation'], context: 8192,
  }] }));
  const input = 'private agent request\n--approve synthetic';
  const options = { env: { ...env, SINUS_HARNESS_POLICY: policy }, input };
  const launch = digest => invoke(runner, ['--report-to', profile, 'agent-run', registered,
    '--sha256', digest, '--input-stdin'], options);
  const before = snapshot().center;
  assert.equal(launch('0'.repeat(64)).status, 1);
  assert.ok(!fs.existsSync(receipt));
  assert.equal(snapshot().center.revision, before.revision);
  const reply = launch(sha256);
  assert.equal(reply.status, 0, reply.stdout + reply.stderr);
  assert.equal(reply.stderr, '');
  const template = graph.nodes.find(node => node.type === 'prompt').template;
  assert.equal(JSON.parse(fs.readFileSync(receipt, 'utf8')), template + '\n' + input);
  assert.equal(reply.stdout, 'PRIVATE_MODEL_REPLY: ' + input.toUpperCase());

  // The same card must progress from running to completed in the persisted board.
  const saved = snapshot();
  const previous = new Set(before.widgets[0].cards.map(card => card.id));
  const added = saved.center.widgets[0].cards.filter(card => !previous.has(card.id));
  assert.equal(saved.center.revision, before.revision + 2);
  assert.equal(added.length, 1);
  const card = added[0];
  assert.equal(card.lane, 'done');
  assert.equal(card.content, 'Completed · ' + graph.nodes.length + ' traced steps');
  assert.ok(saved.history.some(entry => entry.widgets[0].cards.some(c => c.id === card.id && c.lane === 'in_flight')));
  const read = invoke(sinus, ['--command-center', 'widget.read', '--stdin'], { input: JSON.stringify({ widget: target.widget }) });
  assert.equal(read.status, 0, read.stderr + read.stdout);
  assert.deepEqual(JSON.parse(read.stdout).data.cards.find(c => c.id === card.id), card);
  for (const text of ['private agent request', 'PRIVATE_MODEL_REPLY', template, env.SINUS_CENTER_TOKEN]) {
    assert.ok(!JSON.stringify(saved).includes(text));
  }
}

async function verifyLeases(root, env, target, invoke, snapshot) {
  const { setTimeout: delay } = require('node:timers/promises');
  const { once } = require('node:events');
  const graph = path.join(root, 'lease-graph.json');
  const raw = fs.readFileSync(path.join(__dirname, '../../docs/harness-studio/examples/starter.harness.json'));
  const sha256 = createHash('sha256').update(raw).digest('hex');
  const profile = path.join(root, 'lease-profile.json');
  const script = path.join(root, 'deterministic-model.cjs');
  fs.writeFileSync(graph, raw);
  fs.writeFileSync(profile, JSON.stringify({ ...target, sha256, lease: true }));
  fs.writeFileSync(script, [
    "const fs = require('node:fs');",
    "const done = process.argv[2];",
    "fs.readFileSync(0); fs.writeFileSync(done + '.ready','ready');",
    "const end = Date.now() + 25000;",
    "const timer = setInterval(() => {",
    "  if (fs.existsSync(done) || Date.now() > end) { clearInterval(timer); process.stdout.write('synthetic complete'); }",
    "}, 30);",
  ].join('\n'));
  const read = () => {
    const result = invoke(sinus, ['--command-center', 'widget.read', JSON.stringify({ widget: 'reports' })]);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    return JSON.parse(result.stdout).data.cards;
  };
  async function waitUntil(check) {
    const end = Date.now() + 15000;
    while (Date.now() < end) { if (check()) return; await delay(50); }
    assert.fail('Timed out waiting for the synthetic live run');
  }
  const children = [];
  async function launch(name) {
    const done = path.join(root, name);
    const policy = path.join(root, name + '.json');
    fs.writeFileSync(policy, JSON.stringify({ graph: JSON.parse(raw).id, sha256, models: [{
      role: 'writer', executable: process.execPath, cwd: root, args: [script, done],
      capabilities: ['text-generation'], context: 8192,
    }] }));
    const child = spawn(runner, ['--report-to', profile, 'run', graph, '--input', 'PRIVATE_LEASE_FIXTURE'], {
      cwd: root, env: { ...env, SINUS_HARNESS_POLICY: policy, SINUS_CENTER_TOKEN: '22222222-2222-4222-8222-222222222222,' + env.SINUS_CENTER_TOKEN }, windowsHide: true, stdio: 'ignore',
    });
    const exit = once(child,'exit');
    children.push({ child, exit, done });
    await waitUntil(() => fs.existsSync(done + '.ready'));
    return children.at(-1);
  }
  try {
    const first = await launch('finish-first');
    const id = read().find(card => card.lane === 'in_flight').id;
    const second = await launch('finish-second');
    // Keep both model processes alive across the native five-second dashboard refresh interval.
    await delay(5500);
    const active = read().filter(card => card.lane === 'in_flight');
    assert.equal(active.length, 2);
    const secondId = active.find(card => card.id !== id).id;
    const before = snapshot().center.revision;
    first.child.kill('SIGKILL');
    await first.exit;
    const audit = invoke(sinus, ['--command-center','history.query',JSON.stringify({ widget: 'reports', operation: 'report_stale' })]);
    assert.equal(audit.status, 0, audit.stderr + audit.stdout);
    assert.equal(JSON.parse(audit.stdout).data.length, 1);
    const checked = read();
    assert.equal(checked.find(card => card.id === id).lane, 'needs_attention');
    assert.match(checked.find(card => card.id === id).content, /^Stale/);
    assert.equal(checked.find(card => card.id === secondId).lane, 'in_flight');
    assert.equal(snapshot().center.revision, before + 1);
    fs.writeFileSync(second.done,'go');
    const [status] = await second.exit;
    assert.equal(status, 0);
    assert.equal(read().find(card => card.id === secondId).lane, 'done');
    assert.ok(!JSON.stringify(snapshot()).includes('PRIVATE_LEASE_FIXTURE'));
  } finally {
    for (const { child, exit, done } of children) {
      fs.writeFileSync(done,'go');
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      await exit;
    }
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
