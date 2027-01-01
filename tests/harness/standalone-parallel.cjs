'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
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
}

module.exports = checkParallel;
if (require.main === module) {
  const runtime = fs.realpathSync(process.argv[2]);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'parallel acceptance '));
  const env = { HOME: root, USERPROFILE: root, TEMP: root, TMP: root, TMPDIR: root, PATH: '' };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  checkParallel({ runtime, root, env })
    .then(() => console.log('Independent processes reported completion before joining in dependency order.'))
    .catch(error => { console.error(error); process.exitCode = 1; })
    .finally(() => fs.rmSync(root, { recursive: true, force: true }));
}
