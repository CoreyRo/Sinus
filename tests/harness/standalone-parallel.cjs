'use strict';

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const readline = require('node:readline');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function checkParallel({ runtime, root, env }) {
  const work = fs.mkdtempSync(path.join(root, 'parallel agents '));
  const graph = JSON.parse(fs.readFileSync(path.join(__dirname, '../../docs/harness-studio/examples/orchestration.harness.json')));
  graph.flow.steps = [
    { id: 'draft', role: 'editor' },
    { id: 'review', role: 'reviewer' },
    { id: 'summary', needs: ['review', 'draft'] },
  ];
  const graphPath = path.join(work, 'parallel.harness.json');
  const raw = JSON.stringify(graph);
  fs.writeFileSync(graphPath, raw);
  const script = path.join(work, 'barrier.cjs');
  // Neither process may return a value until it sees the other process inside the barrier.
  fs.writeFileSync(script, [
    "const fs = require('node:fs');",
    "const prompt = fs.readFileSync(0, 'utf8');",
    "const match = /^Role: (editor|reviewer)\\nResponsibility: /.exec(prompt);",
    "if (!match || !prompt.endsWith(process.argv[2])) process.exit(2);",
    "const role = match[1];",
    "const other = role === 'editor' ? 'reviewer' : 'editor';",
    "fs.writeFileSync(role + '.ready', String(process.pid), {flag:'wx'});",
    "const deadline = Date.now() + 7000;",
    "const wait = setInterval(() => {",
    "  if (fs.existsSync(other + '.ready') && (role === 'reviewer' || fs.existsSync('review.seen'))) {",
    "    clearInterval(wait); process.stdout.write(role + ':' + process.argv[2]);",
    "  }",
    "  else if (Date.now() >= deadline) { clearInterval(wait); process.exitCode = 3; }",
    "}, 20);",
  ].join('\n'));
  const input = randomUUID();
  const policy = path.join(work, 'policy.json');
  fs.writeFileSync(policy, JSON.stringify({
    graph: graph.id, sha256: createHash('sha256').update(raw).digest('hex'),
    models: [{ role: 'writer', executable: process.execPath, args: [script, input],
      cwd: work, capabilities: ['text-generation'], context: 4096 }],
  }));
  const run = spawn(runtime, ['run', graphPath, '--input', input, '--progress-stdio'], { cwd: work,
    env: { ...env, SINUS_HARNESS_POLICY: policy }, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 25000 });
  const closed = once(run, 'close');
  closed.catch(() => {});
  const progress = [];
  let reply;
  try {
    for await (const line of readline.createInterface({ input: run.stdout, crlfDelay: Infinity })) {
      assert.equal(reply, undefined);
      if (!line.startsWith('progress ')) { reply = JSON.parse(line); continue; }
      assert.ok(!line.includes(input));
      const event = JSON.parse(line.slice(9));
      assert.equal(event.sequence, progress.length + 1);
      progress.push([event.node, event.kind, event.status]);
      // The first scheduled child cannot exit until the second one's completion
      // has crossed the CLI pipe. Buffered or batch-level settlement deadlocks.
      if (event.node === 'workflow.review' && event.status === 'ok') {
        fs.writeFileSync(path.join(work, 'review.seen'), 'release', { flag: 'wx' });
      }
    }
    assert.deepEqual(await closed, [0, null]);
  } finally {
    if (run.exitCode === null) run.kill();
    await closed.catch(() => {});
  }
  assert.deepEqual(progress.filter(([node]) => node.startsWith('workflow.')), [
    ['workflow.draft', 'agent', 'running'], ['workflow.review', 'agent', 'running'],
    ['workflow.review', 'agent', 'ok'], ['workflow.draft', 'agent', 'ok'],
    ['workflow.summary', 'aggregate', 'running'], ['workflow.summary', 'aggregate', 'ok'],
  ]);
  assert.ok(reply.ok);
  assert.deepEqual(reply.steps.filter(step => step.kind === 'agent').map(step => step.node),
    ['workflow.draft', 'workflow.review']);
  assert.deepEqual(JSON.parse(reply.output), [
    { step: 'review', role: 'reviewer', status: 'ok', output: 'reviewer:' + input },
    { step: 'draft', role: 'editor', status: 'ok', output: 'editor:' + input },
  ]);
  const pids = ['editor', 'reviewer'].map(name => fs.readFileSync(path.join(work, name + '.ready'), 'utf8'));
  assert.ok(pids.every(pid => /^[1-9][0-9]*$/.test(pid)));
  assert.notEqual(pids[0], pids[1]);
  for (const mode of ['retry', 'unhandled', 'recover', 'cancel']) {
    await checkFailure({ runtime, work, env, graph, mode });
  }
}

// Each provider attempt is a new local process. Per-role receipts record both
// dispatch count and input even when that process exits unsuccessfully.
function faultAdapter(mode) {
  const prompt = fs.readFileSync(0, 'utf8');
  const role = /^Role: (editor|reviewer|repair)\n/.exec(prompt)[1];
  const log = role + '.jsonl';
  fs.appendFileSync(log, JSON.stringify({ prompt, pid: process.pid }) + '\n');
  const attempts = fs.readFileSync(log, 'utf8').trim().split('\n').length;
  if (mode === 'cancel') {
    const timer = setInterval(() => {
      if (['editor', 'reviewer'].every(id => fs.existsSync(id + '.jsonl'))) {
        clearInterval(timer);
        fs.writeFileSync('cancel', 'stop');
      }
    }, 10);
    setTimeout(() => process.exit(9), 12000);
  } else if (role === 'editor' && (mode !== 'retry' || attempts === 1)) {
    process.exitCode = 2;
  } else {
    process.stdout.write(role + ' completed');
  }
}

async function checkFailure({ runtime, work, env, graph, mode }) {
  const cwd = path.join(work, mode);
  fs.mkdirSync(cwd);
  const steps = [{ id: 'draft', role: 'editor', retries: 1 }, { id: 'review', role: 'reviewer' }];
  const needs = ['draft', 'review'];
  if (mode === 'recover') {
    steps.push({ id: 'rescue', role: 'repair', needs: ['draft'], when: { step: 'draft', status: 'failed' } });
    needs.push('rescue');
  }
  steps.push({ id: 'summary', needs });
  const roles = [...graph.flow.roles, { id: 'repair', requirement: 'writer', responsibility: 'Recover failed drafts.' }];
  const raw = JSON.stringify({ ...graph, flow: { ...graph.flow, steps, roles } });
  const file = path.join(cwd, 'graph.json');
  const policy = path.join(cwd, 'policy.json');
  const cancel = path.join(cwd, 'cancel');
  fs.writeFileSync(file, raw);
  fs.writeFileSync(policy, JSON.stringify({
    graph: graph.id, sha256: createHash('sha256').update(raw).digest('hex'), cancel_file: cancel,
    models: [{ role: 'writer', executable: process.execPath, args: [__filename, '--fault-adapter', mode],
      cwd, capabilities: ['text-generation'], context: 4096 }],
  }));
  const result = spawnSync(runtime, ['run', file, '--input', 'probe'], {
    cwd, env: { ...env, SINUS_HARNESS_POLICY: policy }, encoding: 'utf8', timeout: 20000, windowsHide: true,
  });
  assert.ifError(result.error);
  const reply = JSON.parse(result.stdout);
  const success = mode === 'retry' || mode === 'recover';
  assert.equal(result.status, success ? 0 : 1, result.stdout + result.stderr);
  assert.equal(reply.ok, success);
  if (!success) assert.ok(!reply.steps.some(step => step.node === 'workflow.summary'));
  function calls(role) {
    const log = path.join(cwd, role + '.jsonl');
    return fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
  }
  assert.equal(calls('editor').length, mode === 'cancel' ? 1 : 2);
  assert.equal(calls('reviewer').length, 1);
  assert.equal(calls('repair').length, mode === 'recover' ? 1 : 0);
  if (mode === 'cancel') {
    assert.match(reply.error, /cancel/i);
    assert.ok(Date.now() - fs.statSync(cancel).mtimeMs < 6000, 'cancellation must interrupt waiting children');
    for (const { pid } of [...calls('editor'), ...calls('reviewer')]) {
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline) {
        try { process.kill(pid, 0); } catch (error) { assert.equal(error.code, 'ESRCH'); break; }
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    }
  } else if (mode === 'unhandled') {
    assert.match(reply.error, /unhandled orchestration failure/i);
  } else {
    const failed = mode === 'recover';
    const draft = { step: 'draft', role: 'editor', status: failed ? 'failed' : 'ok', output: failed ? '' : 'editor completed' };
    const expected = [draft, { step: 'review', role: 'reviewer', status: 'ok', output: 'reviewer completed' }];
    if (failed) {
      const prompt = calls('repair')[0].prompt;
      assert.deepEqual(JSON.parse(prompt.slice(prompt.indexOf('\n\n') + 2)), [draft]);
      expected.push({ step: 'rescue', role: 'repair', status: 'ok', output: 'repair completed' });
    }
    assert.deepEqual(JSON.parse(reply.output), expected);
  }
}

module.exports = checkParallel;
if (require.main === module && process.argv[2] === '--fault-adapter') {
  faultAdapter(process.argv[3]);
} else if (require.main === module) {
  const runtime = fs.realpathSync(process.argv[2]);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'parallel acceptance '));
  const env = { HOME: root, USERPROFILE: root, TEMP: root, TMP: root, TMPDIR: root, PATH: '' };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  checkParallel({ runtime, root, env })
    .then(() => console.log('Parallel progress, sibling failure, retry, recovery and cancellation passed.'))
    .catch(error => { console.error(error); process.exitCode = 1; })
    .finally(() => fs.rmSync(root, { recursive: true, force: true }));
}
