'use strict';

// node tests/harness/aorta-offline.cjs <sinus-harness> <aorta> <blood>
// The relocated bundle launches this file in adapter mode. Only the host knows
// the installed binaries. Neither the graph nor the request selects a command.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isolatedEnv, toolDriver } = require('./standalone-live.cjs');

const question = 'When do I need move?';

function ask(aorta, blood, cwd) {
  const env = { ...isolatedEnv(cwd), BLOOD_BIN: blood, AORTA_NO_UPDATE_CHECK: '1' };
  const result = spawnSync(aorta, ['ask', question], { cwd, env, encoding: 'utf8', timeout: 8000, windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const answer = JSON.parse(result.stdout);
  assert.equal(answer.ok, true);
  assert.ok(answer.hits.some(hit => /\bmove\b/.test(hit.text)), 'Expected a relevant local Blood guide passage.');
  return answer;
}

function adapter(aorta, blood, receipt) {
  const input = fs.readFileSync(0, 'utf8');
  fs.appendFileSync(receipt, JSON.stringify(input) + '\n');
  assert.equal(input, question);
  process.stdout.write(JSON.stringify(ask(aorta, blood, process.cwd())));
}

async function run() {
  assert.equal(process.argv.length, 5, 'Pass the paths to sinus-harness, Aorta and Blood.');
  const [runtime, aorta, blood] = process.argv.slice(2).map(file => fs.realpathSync.native(file));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aorta offline '));
  try {
    const expected = ask(aorta, blood, root);
    const receipt = path.join(root, 'requests.jsonl');
    const testTool = toolDriver(runtime, root, root, isolatedEnv(root));
    await testTool({
      id: 'guide', kind: 'custom.call', input: question, deniedInputs: ['Another question'],
      binding: { program: process.execPath, args: [__filename, '--lookup', aorta, blood, receipt], cwd: root },
      verify(output) { assert.deepEqual(JSON.parse(output), expected); },
    });
    assert.equal(fs.readFileSync(receipt, 'utf8'), JSON.stringify(question) + '\n',
      'Only one approved query should reach the offline adapter.');
    console.log('Relocated MCP bundle matched the local Aorta guide search and denied the unapproved input.');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

if (process.argv[2] === '--lookup') adapter(...process.argv.slice(3));
else run().catch(error => { console.error(error); process.exitCode = 1; });
