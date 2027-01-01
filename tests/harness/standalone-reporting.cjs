'use strict';

// Pass a standalone runner and Sinus built for the same platform. Both processes
// see an isolated profile with one synthetic, widget-scoped owner grant.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');

const [runnerPath, sinusPath] = process.argv.slice(2);
assert.ok(runnerPath && sinusPath, 'Pass sinus-harness and Sinus executable paths');
const runner = fs.realpathSync(runnerPath);
const sinus = fs.realpathSync(sinusPath);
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
    ['agent-run', graph, '--sha256', sha256, '--input-stdin'],
  ]) {
    const attempt = invoke(runner, ['--report-to', profile, ...args], args[0] === 'agent-run' ? { input: privateText } : {});
    assert.equal(attempt.status, 0, attempt.stdout + attempt.stderr);
    assert.equal(attempt.stderr, '');
  }
  assert.equal(snapshot().center.widgets[0].cards.length, 6);
  const revision = snapshot().center.revision;
  const denied = invoke(runner, ['--report-to', profile, ...command], { env: { ...env, SINUS_CENTER_TOKEN: 'invalid' } });
  assert.match(denied.stderr, /not acknowledged/);
  assert.equal(snapshot().center.revision, revision);
  fs.writeFileSync(profile, JSON.stringify({ ...target, sha256: 'wrong' }));
  assert.equal(invoke(runner, ['--report-to', profile, ...command]).status, 2);
  assert.equal(snapshot().center.revision, revision);
  console.log('Standalone runner and Sinus CLI verified scoped reporting, privacy, denied grants and graph pinning.');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
