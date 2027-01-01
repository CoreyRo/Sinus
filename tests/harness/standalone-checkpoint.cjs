'use strict';

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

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
    "if (text.includes('stop-after-dispatch')) setTimeout(() => process.exit(0), 600);",
    "else process.stdout.write('synthetic result');",
  ].join('\n'));
  const policy = { graph: graph.id, sha256: createHash('sha256').update(raw).digest('hex'),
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
  const prefix = makeSession();
  // Restore the exact committed boundary following the model, before the output node.
  for (const name of ['memory.txt','state-0.json','claim-0','state-1.json','claim-1','state-2.json','claim-2','state-3.json']) {
    fs.copyFileSync(path.join(finished, name), path.join(prefix, name));
  }
  assert.equal(call(args('session-resume', prefix)).output, run.output);
  assert.equal(fs.readFileSync(receipt, 'utf8'), 'called\n');
  call(args('session-memory', prefix, '--set', 'bounded memory'));
  assert.equal(call(args('session-memory', prefix)).memory, 'bounded memory');
  call(args('session-memory', prefix, '--reset'));
  assert.equal(call(args('session-memory', prefix)).memory, '');
  fs.writeFileSync(policyPath, JSON.stringify({ ...policy, models: [{ ...policy.models[0], context: 9000 }] }));
  assert.equal(call(args('session-resume', finished), 1).ok, false);
  fs.writeFileSync(policyPath, JSON.stringify(policy));
  const stopped = makeSession();
  const child = spawn(runtime, args('session-run', stopped, '--input', 'stop-after-dispatch'), { cwd: base, env: host, stdio: 'ignore' });
  const closed = once(child, 'close');
  try {
    const until = Date.now() + 10000;
    while (fs.readFileSync(receipt, 'utf8') !== 'called\ncalled\n') {
      assert.ok(Date.now() < until && child.exitCode === null, 'synthetic adapter did not start');
      await delay(10);
    }
  } finally { child.kill('SIGKILL'); await closed; }
  assert.match(call(args('session-resume', stopped), 1).error, /claimed/);
  assert.equal(fs.readFileSync(receipt, 'utf8'), 'called\ncalled\n');
  await delay(650); // Allow the bounded synthetic child to exit on hosts without parent-death signalling.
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
