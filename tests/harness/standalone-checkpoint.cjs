'use strict';

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

// A report destination is invoked with a fixed argv, so use an executable
// fixture on Windows and an executable script on Unix. Both handshake through
// files in their own private directory and terminate independently of the host.
function makeBlockingReporter(base) {
  const cwd = fs.mkdtempSync(path.join(base, 'report-'));
  if (process.platform === 'win32') {
    const source = path.join(cwd, 'Wait.cs');
    const program = path.join(cwd, 'wait.exe');
    fs.writeFileSync(source, [
      'using System.IO;',
      'using System.Threading;',
      'class Wait { static void Main() {',
      '  File.WriteAllText("waiting", "ready");',
      '  for (int i = 0; i < 150 && !File.Exists("release"); i++) Thread.Sleep(10);',
      '  File.WriteAllText("done", "done");',
      '} }',
    ].join('\n'));
    const csc = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe');
    const built = spawnSync(csc, ['/nologo', '/out:' + program, source], { cwd, encoding: 'utf8', timeout: 30000 });
    assert.ifError(built.error);
    assert.equal(built.status, 0, built.stdout + built.stderr);
    return program;
  }
  const program = path.join(cwd, 'wait');
  fs.writeFileSync(program, '#!/bin/sh\nprintf ready > waiting\ni=0\nwhile [ "$i" -lt 150 ] && [ ! -f release ]; do /bin/sleep 0.01; i=$((i+1)); done\nprintf done > done\n', { mode: 0o700 });
  return program;
}

async function checkpoints({ runtime, root, env }) {
  const base = fs.mkdtempSync(path.join(root, 'sessions-'));
  const raw = fs.readFileSync(path.join(__dirname, '../../docs/harness-studio/examples/starter.harness.json'));
  const graph = JSON.parse(raw);
  const graphPath = path.join(base, 'graph.json');
  const policyPath = path.join(base, 'policy.json');
  const adapter = path.join(base, 'fixture.cjs');
  const receipt = path.join(base, 'invocations.txt');
  fs.writeFileSync(graphPath, raw);
  fs.writeFileSync(adapter, [
    "const fs = require('node:fs');",
    "const text = fs.readFileSync(0, 'utf8');",
    "fs.appendFileSync(process.argv[2], 'called\\n');",
    "if (text.includes('stop-after-dispatch')) setTimeout(() => process.exit(0), 1500);",
    "else process.stdout.write('synthetic result');",
  ].join('\n'));
  const cancelFile = path.join(base, 'cancel');
  const policy = { graph: graph.id, sha256: createHash('sha256').update(raw).digest('hex'), cancel_file: cancelFile,
    models: [{ role: 'writer', executable: process.execPath, args: [adapter, receipt],
      capabilities: ['text-generation'], context: 8192, cwd: base }] };
  fs.writeFileSync(policyPath, JSON.stringify(policy));
  const host = { ...env, SINUS_HARNESS_POLICY: policyPath };
  function makeSession() { return fs.mkdtempSync(path.join(base, 'state-')); }
  function args(verb, directory, ...rest) { return [verb, graphPath, '--session-dir', directory, ...rest]; }
  function call(argv, expected = 0) {
    const result = spawnSync(runtime, argv, { cwd: base, env: host, encoding: 'utf8', timeout: 15000 });
    assert.equal(result.status, expected, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  }
  const finished = makeSession();
  const run = call(args('session-run', finished, '--input', 'normal'));
  assert.equal(run.output, 'synthetic result');
  assert.deepEqual(call(args('session-resume', finished)), run);
  assert.equal(fs.readFileSync(receipt, 'utf8'), 'called\n');
  // Synthetic v1 files use the normalized host policy digest, never the
  // operator's actual policy, projects, model credentials or prior history.
  function legacyPrefix(next) {
    const prefix = makeSession();
    const binding = { graph: graph.id, sha256: policy.sha256, models: [{
      role: 'writer', executable: process.execPath, cwd: base, args: [adapter, receipt],
      capabilities: ['text-generation'], context: 8192, credential: '', provider: '', route: '', model: '', effort: ''
    }], grants: [], bindings: [], tools: { workspace: '', capabilities: [], files: [], tests: [] },
    approvals: [], cancel_file: cancelFile };
    const digest = createHash('sha256').update(JSON.stringify(binding)).digest('hex');
    fs.writeFileSync(path.join(prefix, 'memory.txt'), 'legacy notes');
    const values = [{}, { note: 'normal' }, { brief: graph.nodes[1].template + '\nnormal' }, { draft: run.output }];
    for (let i = 0; i <= next; i++) {
      if (i !== 0) fs.writeFileSync(path.join(prefix, 'claim-' + (i - 1)), 'claimed\n');
      const state = { format: 'sinus.session.v1', directory: '', graph_hash: policy.sha256,
        policy_hash: digest, input: i === 0 ? 'normal' : '', next: i, elapsed_ms: i,
        run: { ok: false, error: '', output: '', steps: run.steps.slice(0,i), tokens: i === 3 ? run.tokens : 0 },
        values: values[i] };
      fs.writeFileSync(path.join(prefix, 'state-' + i + '.json'), JSON.stringify(state));
    }
    return prefix;
  }
  const incompatible = legacyPrefix(2);
  const tail = path.join(incompatible, 'state-2.json');
  const original = fs.readFileSync(tail, 'utf8');
  for (const change of [{graph_hash:'wrong'}, {policy_hash:'wrong'}, {next: 1}, {next: 500}, {values:{note:'stale'}}]) {
    fs.writeFileSync(tail, JSON.stringify({ ...JSON.parse(original), ...change }));
    assert.equal(call(args('session-resume', incompatible, '--import-v1'), 1).ok, false);
    assert.equal(fs.existsSync(path.join(incompatible, 'checkpoints.bin')), false);
    assert.equal(fs.existsSync(path.join(incompatible, 'claim-2')), false);
  }
  const unreadable = legacyPrefix(2);
  fs.writeFileSync(path.join(unreadable, 'memory.txt'), Buffer.alloc(65537, 120));
  assert.equal(call(args('session-resume', unreadable, '--import-v1'), 1).ok, false);
  assert.equal(fs.existsSync(path.join(unreadable, 'checkpoints.bin')), false);
  const prefix = legacyPrefix(3);
  assert.equal(call(args('session-resume', prefix), 1).ok, false);
  assert.equal(call(args('session-memory', prefix, '--reset'), 1).ok, false);
  assert.equal(fs.existsSync(path.join(prefix, 'checkpoints.bin')), false);
  assert.equal(call(args('session-resume', prefix, '--import-v1')).output, run.output);
  assert.equal(fs.readFileSync(path.join(prefix, 'claim-3'), 'utf8'), 'claimed\n');
  assert.equal(call(args('session-memory', prefix)).memory, 'legacy notes');
  assert.equal(call(args('session-resume', prefix, '--import-v1'), 1).ok, false);
  assert.equal(call(args('session-resume', prefix)).output, run.output);
  assert.equal(fs.readFileSync(receipt, 'utf8'), 'called\n');
  call(args('session-memory', prefix, '--set', 'bounded memory'));
  assert.equal(call(args('session-memory', prefix)).memory, 'bounded memory');
  call(args('session-memory', prefix, '--reset'));
  assert.equal(call(args('session-memory', prefix)).memory, '');
  assert.equal(fs.readFileSync(path.join(prefix, 'memory.txt'), 'utf8'), 'legacy notes');
  // A damaged ledger must never fall back to the old prefix, even with opt-in.
  const damaged = legacyPrefix(3);
  fs.writeFileSync(path.join(damaged, 'checkpoints.bin'), 'truncated');
  assert.equal(call(args('session-resume', damaged), 1).ok, false);
  assert.equal(call(args('session-resume', damaged, '--import-v1'), 1).ok, false);
  assert.equal(fs.readFileSync(path.join(damaged, 'checkpoints.bin'),'utf8'), 'truncated');
  // A look-alike memory entry must be refused before creating a ledger.
  const invalidMemory = legacyPrefix(2);
  fs.unlinkSync(path.join(invalidMemory, 'memory.txt'));
  fs.mkdirSync(path.join(invalidMemory, 'memory.txt'));
  assert.equal(call(args('session-resume', invalidMemory, '--import-v1'), 1).ok, false);
  assert.equal(fs.existsSync(path.join(invalidMemory, 'checkpoints.bin')), false);
  fs.writeFileSync(policyPath, JSON.stringify({ ...policy, models: [{ ...policy.models[0], context: 9000 }] }));
  assert.equal(call(args('session-resume', finished), 1).ok, false);
  fs.writeFileSync(policyPath, JSON.stringify(policy));
  function invocations() { return fs.readFileSync(receipt, 'utf8').trim().split('\n').length; }
  function launch(argv, overrides = {}) {
    return spawn(runtime, argv, { cwd: base, env: { ...host, ...overrides }, stdio: 'ignore', windowsHide: true });
  }
  async function interrupt(child, closed) {
    assert.ok(child.pid && child.kill('SIGKILL'), 'expected a running session process');
    const [, signal] = await closed;
    assert.equal(signal, 'SIGKILL');
  }
  // Restore a clean boundary immediately before the first external effect.
  const preclaim = legacyPrefix(2);
  // A cancellation already present at import must not claim a new native step.
  fs.writeFileSync(cancelFile, 'cancel', { flag: 'wx' });
  assert.match(call(args('session-resume', preclaim, '--import-v1'), 1).error, /cancelled/);
  fs.unlinkSync(cancelFile);
  const legacyFence = path.join(preclaim, 'claim-2');
  assert.equal(fs.readFileSync(legacyFence, 'utf8'), 'claimed\n');
  assert.throws(() => fs.writeFileSync(legacyFence, 'claimed\n', {flag:'wx'}), { code:'EEXIST' });
  const ambiguous = legacyPrefix(2);
  fs.writeFileSync(path.join(ambiguous,'claim-2'), 'claimed\n');
  assert.match(call(args('session-resume', ambiguous, '--import-v1'), 1).error, /claimed/);
  assert.match(call(args('session-resume', ambiguous), 1).error, /claimed/);
  const hole = legacyPrefix(2);
  fs.unlinkSync(path.join(hole, 'claim-0'));
  assert.equal(call(args('session-resume', hole, '--import-v1'), 1).ok, false);
  assert.equal(fs.existsSync(path.join(hole, 'checkpoints.bin')), false);
  const malformed = legacyPrefix(2);
  fs.writeFileSync(path.join(malformed,'claim-1'), 'unknown\n');
  assert.equal(call(args('session-resume', malformed, '--import-v1'), 1).ok, false);
  assert.equal(invocations(), 1);
  const target = path.join(base, 'report.json');
  const reporter = makeBlockingReporter(base);
  for (let attempt = 0; attempt < 2; attempt++) {
    const cwd = fs.mkdtempSync(path.join(base, 'barrier-'));
    const program = path.join(cwd, path.basename(reporter));
    fs.copyFileSync(reporter, program);
    fs.writeFileSync(target, JSON.stringify({ program, sha256: policy.sha256, project: '', dashboard: 'test', widget: 'test' }));
    // Session restore starts reporting only after validating persisted state,
    // and waits for its reporter before entering the next model node.
    const child = launch(['--report-to', target, ...args('session-resume', preclaim)], { SINUS_CENTER_TOKEN: 'fixture' });
    const closed = once(child, 'close');
    try {
      const until = Date.now() + 5000;
      while (!fs.existsSync(path.join(cwd, 'waiting'))) {
        assert.ok(Date.now() < until && child.exitCode === null, 'checkpoint reporter did not start');
        await delay(10);
      }
      assert.ok(!fs.existsSync(path.join(cwd, 'done')));
    } finally {
      try { await interrupt(child, closed); }
      finally { fs.writeFileSync(path.join(cwd, 'release'), 'release'); }
    }
    fs.writeFileSync(cancelFile, 'cancel', { flag: 'wx' });
    const cancelled = call(args('session-resume', preclaim), 1);
    assert.match(cancelled.error, /cancelled/);
    fs.unlinkSync(cancelFile);
    assert.ok(fs.existsSync(path.join(preclaim, 'state-2.json')));
    assert.equal(fs.readFileSync(legacyFence, 'utf8'), 'claimed\n');
    assert.equal(invocations(), 1);
  }
  assert.deepEqual(call(args('session-resume', preclaim)), run);
  assert.deepEqual(call(args('session-resume', preclaim)), run);
  assert.equal(invocations(), 2);

  // Repeat the real post-dispatch crash in separate sessions. Every restart of
  // either uncertain session must preserve the claim and refuse fresh effects.
  for (let cycle = 0; cycle < 2; cycle++) {
    const stopped = makeSession();
    const expected = invocations() + 1;
    const child = launch(args('session-run', stopped, '--input', 'stop-after-dispatch'));
    const closed = once(child, 'close');
    try {
      const until = Date.now() + 10000;
      while (invocations() < expected) {
        assert.ok(Date.now() < until && child.exitCode === null, 'synthetic adapter did not start');
        await delay(10);
      }
      assert.ok(fs.existsSync(path.join(stopped, 'checkpoints.bin')));
      assert.ok(!fs.existsSync(path.join(stopped, 'state-3.json')));
    } finally { await interrupt(child, closed); }
    for (let restart = 0; restart < 2; restart++) {
      assert.match(call(args('session-resume', stopped), 1).error, /claimed/);
      assert.equal(invocations(), expected);
      assert.ok(!fs.existsSync(path.join(stopped, 'state-3.json')));
    }
  }
  await delay(1550); // Let the bounded adapter exit on hosts without parent-death signalling.
  assert.equal(invocations(), 4);
}

module.exports = checkpoints;
if (require.main === module) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-checkpoint-'));
  const env = { HOME:root, USERPROFILE:root, TEMP:root, TMP:root, PATH:path.dirname(process.execPath) };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  checkpoints({ runtime:fs.realpathSync(process.argv[2]), root, env })
    .then(() => console.log('Session restore, memory reset and interrupted dispatch passed.'))
    .finally(() => fs.rmSync(root, { recursive:true, force:true }))
    .catch(error => { console.error(error); process.exitCode = 1; });
}
