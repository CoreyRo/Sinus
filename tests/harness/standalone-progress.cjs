'use strict';

// A local echo child cannot finish until this client sees its running frame.
// A buffered implementation that replays the trace at exit fails the barrier.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

module.exports = async function progress({ runtime, root, env }) {
  const folder = fs.mkdtempSync(path.join(root, 'private trace '));
  const file = name => path.join(folder, name);
  const graph = {
    format: 'sinus.harness', version: '0.1', id: 'local', title: 'Local echo',
    limits: { maxSteps: 3, maxTokens: 4096, timeoutSeconds: 10 },
    modelRequirements: [{ id: 'writer', capabilities: ['text-generation'], minContextTokens: 4096 }],
    nodes: [{ id: 'note', type: 'input' }, { id: 'draft', type: 'model', requirement: 'writer' }, { id: 'result', type: 'output' }],
    edges: [
      { id: 'one', from: { node: 'note', port: 'text' }, to: { node: 'draft', port: 'prompt' } },
      { id: 'two', from: { node: 'draft', port: 'text' }, to: { node: 'result', port: 'text' } },
    ],
  };
  const body = JSON.stringify(graph);
  const privateText = 'progress {"status":"private"}\n' + randomUUID();
  fs.writeFileSync(file('graph.json'), body);
  fs.writeFileSync(file('input.txt'), privateText);
  fs.writeFileSync(file('echo.cjs'), `
    const fs = require('node:fs');
    const body = fs.readFileSync(0);
    const deadline = Date.now() + 6000;
    while (!fs.existsSync('release')) {
      if (Date.now() > deadline) process.exit(4);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
    process.stdout.write(body);
  `);
  const policy = {
    graph: graph.id, sha256: createHash('sha256').update(body).digest('hex'),
    models: [{ role: 'writer', executable: process.execPath, args: [file('echo.cjs')], cwd: folder,
      capabilities: ['text-generation'], context: 4096 }],
  };
  fs.writeFileSync(file('policy.json'), JSON.stringify(policy));
  const child = spawn(runtime, ['run', file('graph.json'), '--input-file', file('input.txt'), '--progress-stdio'], {
    cwd: folder, env: { ...env, SINUS_HARNESS_POLICY: file('policy.json') },
    stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 15000,
  });
  const closed = once(child, 'close');
  closed.catch(() => {});
  const frames = [];
  let terminal;
  try {
    for await (const line of readline.createInterface({ input: child.stdout, crlfDelay: Infinity })) {
      assert.equal(terminal, undefined, 'Unexpected data after the terminal response');
      if (!line.startsWith('progress ')) {
        terminal = JSON.parse(line);
        continue;
      }
      const frame = JSON.parse(line.slice(9));
      assert.deepEqual(Object.keys(frame).sort(), ['kind', 'node', 'sequence', 'status']);
      assert.equal(frame.sequence, frames.length + 1);
      frames.push([frame.node, frame.kind, frame.status]);
      if (frame.node === 'draft' && frame.status === 'running') {
        assert.equal(child.exitCode, null);
        fs.writeFileSync(file('release'), 'open', { flag: 'wx' });
      }
    }
    assert.deepEqual(await closed, [0, null]);
    assert.deepEqual(frames, graph.nodes.flatMap(node => ['running', 'ok'].map(status => [node.id, node.type, status])));
    assert.equal(terminal.ok, true);
    assert.equal(terminal.output, privateText);
  } finally {
    if (child.exitCode === null) child.kill();
    await closed.catch(() => {});
  }
};
