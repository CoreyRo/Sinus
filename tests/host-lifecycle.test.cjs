'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const host = path.resolve(__dirname, '../assets/compat/host.cjs');

test('an explicitly requested command pair shares one activation and deactivates once', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-pair-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ main: 'index.cjs' }));
  fs.writeFileSync(path.join(root, 'index.cjs'), `
    const vscode = require('vscode');
    exports.activate = ctx => {
      console.log('activate');
      let state = '';
      ctx.subscriptions.push(vscode.commands.registerCommand('prepare', () => { state = 'prepared'; }));
      ctx.subscriptions.push(vscode.commands.registerCommand('inspect', () => vscode.window.showInformationMessage(state)));
      ctx.subscriptions.push(vscode.languages.registerDocumentSymbolProvider('plaintext', {
        provideDocumentSymbols() { return [{ name: 'Station', range: new vscode.Range(0,0,0,0) }]; }
      }));
    };
    exports.deactivate = () => console.log('deactivate');
  `);
  for (const followup of ['', 'inspect', 'missing']) {
    const child = spawnSync(process.execPath, [host, root, 'prepare'], { cwd: root,
      input: JSON.stringify({ file: 'file.txt', text: '', followup, request_outline: followup === 'inspect' }), encoding: 'utf8', timeout: 10000 });
    assert.ifError(child.error);
    assert.equal(child.status, 0);
    const lines = child.stdout.trim().split(/\r?\n/).filter(Boolean);
    const result = JSON.parse(lines.pop().slice('PULSE_RESULT:'.length));
    assert.deepEqual(lines, ['activate', 'deactivate']);
    if (followup === 'missing') assert.equal(result.ok, false);
    else if (followup) assert.deepEqual(result, { ok: true, text: '', message: 'prepared', outline: [{ name: 'Station', line: 0 }] });
    else assert.deepEqual(result, { ok: true, text: '', message: '' });
  }
});

function invoke(t, scenario, esm = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse lifecycle '));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const main = esm ? 'main.mjs' : 'main.cjs';
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ main }));
  fs.writeFileSync(path.join(root, main), `
    ${esm ? "import * as vscode from 'vscode';" : "const vscode = require('vscode');"}
    const scenario = process.env.PULSE_TEST_SCENARIO;
    ${esm ? 'export const activate' : 'exports.activate'} = context => {
      context.subscriptions.push(
        { dispose() { console.log('first'); } },
        vscode.Disposable.from(new vscode.Disposable(async () => {
          await new Promise(resolve => setTimeout(resolve, 5));
          console.log('second');
          if (scenario !== 'success') throw new Error('dispose failed');
        }))
      );
      if (scenario === 'activate') throw new Error('activate failed');
      vscode.commands.registerCommand('run', () => {
        console.log('command');
        if (scenario === 'command') throw new Error('command failed');
        if (scenario === 'odd') throw { message: 1n };
      });
      setInterval(() => {}, 1000);
    };
    ${esm ? 'export const deactivate' : 'exports.deactivate'} = async () => {
      await new Promise(resolve => setTimeout(resolve, 5));
      console.log('deactivate');
      if (scenario === 'deactivate') throw new Error('deactivate failed');
    };
  `);
  const child = spawnSync(process.execPath, [host, root, 'run'], {
    cwd: root,
    env: { ...process.env, PULSE_TEST_SCENARIO: scenario },
    input: JSON.stringify({ file: path.join(root, 'sample.txt'), text: 'abc', caret: 0, anchor: 0 }),
    encoding: 'utf8',
    timeout: 10000
  });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  const lines = child.stdout.trim().split(/\r?\n/).filter(Boolean);
  const response = lines.pop();
  assert.match(response, /^PULSE_RESULT:/);
  const expected = ['deactivate', 'second', 'first'];
  if (scenario !== 'activate') expected.unshift('command');
  assert.deepEqual(lines, expected);
  return JSON.parse(response.slice('PULSE_RESULT:'.length));
}

test('host waits for cleanup before returning and exits despite extension timers', t => {
  assert.deepEqual(invoke(t, 'success'), { ok: true, text: 'abc', message: '' });
});

for (const stage of ['activate', 'command', 'deactivate', 'dispose']) {
  test(`host completes cleanup and reports the first failure at ${stage}`, t => {
    assert.deepEqual(invoke(t, stage), { ok: false, error: stage + ' failed' });
  });
}

test('host converts a non-JSON error message to text', t => {
  assert.deepEqual(invoke(t, 'odd'), { ok: false, error: '1' });
});

test('ES module cleanup runs after a failed activation and after a successful command', t => {
  assert.deepEqual(invoke(t, 'activate', true), { ok: false, error: 'activate failed' });
  assert.deepEqual(invoke(t, 'success', true), { ok: true, text: 'abc', message: '' });
});
