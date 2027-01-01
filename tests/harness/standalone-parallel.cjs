'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function checkParallel({ runtime, root, env }) {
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
    "  if (fs.existsSync(other + '.ready')) { clearInterval(wait); process.stdout.write(role + ':' + process.argv[2]); }",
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
  const run = spawnSync(runtime, ['run', graphPath, '--input', input, '--progress-stdio'], { cwd: work,
    env: { ...env, SINUS_HARNESS_POLICY: policy }, encoding: 'utf8', windowsHide: true, timeout: 25000 });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const lines = run.stdout.trimEnd().split(/\r?\n/);
  const reply = JSON.parse(lines.pop());
  const progress = lines.map((line, index) => {
    assert.ok(line.startsWith('progress ') && !line.includes(input));
    const event = JSON.parse(line.slice(9));
    assert.equal(event.sequence, index + 1);
    return [event.node, event.kind, event.status];
  });
  assert.deepEqual(progress.filter(([node]) => node.startsWith('workflow.')), [
    ['workflow.draft', 'agent', 'running'], ['workflow.review', 'agent', 'running'],
    ['workflow.draft', 'agent', 'ok'], ['workflow.review', 'agent', 'ok'],
    ['workflow.summary', 'aggregate', 'running'], ['workflow.summary', 'aggregate', 'ok'],
  ]);
  assert.ok(reply.ok);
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
  try {
    checkParallel({ runtime, root, env });
    console.log('Independent model processes crossed the barrier and joined in dependency order.');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
