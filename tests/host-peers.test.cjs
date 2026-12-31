'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const host = path.resolve(__dirname, '../assets/compat/host.cjs');
const main = `
  const vscode = require('vscode');
  exports.activate = ctx => {
    console.log('main active');
    ctx.subscriptions.push({ dispose() { console.log('main disposed'); } });
    vscode.commands.registerCommand('run', async () => {
      const peer = vscode.extensions.getExtension('EXAMPLE.HELPER');
      if (!peer) return vscode.window.showInformationMessage('no peer');
      if (peer.exports !== await peer.activate()) throw Error('API identity changed');
      return vscode.window.showInformationMessage(peer.exports.label + ':' + vscode.extensions.all.length);
    });
  };
`;
const helper = `
  import { extensions } from 'vscode';
  export function activate(ctx) {
    console.log('peer active');
    ctx.subscriptions.push({ dispose() { console.log('peer disposed'); } });
    return { label: extensions.getExtension('example.helper') === ctx.extension ? ctx.extension.id : 'wrong context' };
  }
`;

function run(t, fields, peerSource = helper, peerMain = 'main.mjs', external = false) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus peers '));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const root = path.join(project, 'extension');
  const peer = external ? path.join(project, 'approved helper') : path.join(root, 'node_modules', 'helper');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(peer, { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ ...fields, publisher: 'example', name: 'client', main: 'main.cjs' }));
  fs.writeFileSync(path.join(root, 'main.cjs'), main);
  fs.writeFileSync(path.join(peer, 'package.json'), JSON.stringify({ publisher: 'example', name: 'helper', main: peerMain }));
  fs.writeFileSync(path.join(peer, 'main.mjs'), peerSource);
  const child = spawnSync(process.execPath, [host, root, 'run'], { cwd: project,
    input: JSON.stringify({ file: 'sample.txt', text: '', peer_folder: external ? peer : '' }), encoding: 'utf8', timeout: 10000 });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  const trace = child.stdout.trim().split(/\r?\n/).filter(Boolean);
  const last = trace.pop();
  assert.match(last, /^PULSE_RESULT:/);
  return { trace, result: JSON.parse(last.slice('PULSE_RESULT:'.length)) };
}

const declarations = { extensionDependencies: ['Example.Helper'], bundledDependencies: ['helper'] };

test('only a separately selected external peer matching its declared extension ID activates', t => {
  const approved = run(t, { extensionDependencies: ['Example.Helper'] }, helper, 'main.mjs', true);
  assert.equal(approved.result.message, 'example.helper:2');
  assert.deepEqual(approved.trace, ['peer active', 'main active', 'main disposed', 'peer disposed']);
  const rejected = run(t, { extensionDependencies: ['example.unrelated'] }, helper, 'main.mjs', true);
  assert.equal(rejected.result.ok, false);
  assert.match(rejected.result.error, /not a declared/);
  assert.deepEqual(rejected.trace, []);
});

test('a bundled ESM peer activates before its consumer, exposes exports once and disposes last', t => {
  const { trace, result } = run(t, declarations);
  assert.equal(result.ok, true, result.error);
  assert.equal(result.message, 'example.helper:2');
  assert.deepEqual(trace, ['peer active', 'main active', 'main disposed', 'peer disposed']);
});

test('peer discovery requires both explicit declarations', t => {
  for (const fields of [{}, { extensionDependencies: ['example.helper'] }, { bundleDependencies: ['helper'] },
    { bundleDependencies: ['helper'], extensionDependencies: ['another.helper'] }]) {
    const { result, trace } = run(t, fields);
    assert.equal(result.message, 'no peer');
    assert.deepEqual(trace, ['main active', 'main disposed']);
  }
});

test('a peer entry outside its package is rejected before extension code runs', t => {
  const { trace, result } = run(t, declarations, helper, '../../main.cjs');
  assert.equal(result.ok, false);
  assert.match(result.error, /inside its extension directory/);
  assert.deepEqual(trace, []);
});

test('failed peer activation disposes its subscriptions before reporting failure', t => {
  const { trace, result } = run(t, declarations, helper.replace('return { label:', "throw Error('peer failed'); return { label:"));
  assert.deepEqual(result, { ok: false, error: 'peer failed' });
  assert.deepEqual(trace, ['peer active', 'peer disposed']);
});
