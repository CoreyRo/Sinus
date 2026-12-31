'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const host = path.resolve(__dirname, '../assets/compat/host.cjs');

function fixture(t) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus sequence '));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const root = path.join(project, 'main');
  const peer = path.join(project, 'approved');
  function write(folder, manifest, source) {
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ publisher: 'demo', ...manifest }));
    fs.writeFileSync(path.join(folder, manifest.main), source);
  }
  const sharedPeer = `
    export function activate(ctx) {
      console.log('activate', ctx.extension.id);
      ctx.subscriptions.push({ dispose() { console.log('dispose', ctx.extension.id); } });
      return { count: 0 };
    }
  `;
  write(path.join(root, 'node_modules', 'local'), { name: 'local', main: 'index.mjs' }, sharedPeer);
  write(peer, { name: 'external', main: 'index.mjs' }, sharedPeer);
  write(root, {
    name: 'primary', main: 'index.cjs', bundleDependencies: ['local'],
    extensionDependencies: ['demo.local', 'Demo.External'],
    contributes: { commands: ['step', 'finish', 'fail'].map(command => ({ command, title: command })) }
  }, `
    const vscode = require('vscode');
    const assert = require('node:assert/strict');
    const getPeers = () => ['demo.local', 'DEMO.EXTERNAL'].map(id => vscode.extensions.getExtension(id));
    exports.activate = ctx => {
      console.log('activate', ctx.extension.id);
      const peers = getPeers();
      assert.equal(vscode.extensions.all.length, 3);
      for (const id of ['step', 'finish', 'fail']) {
        ctx.subscriptions.push(vscode.commands.registerCommand(id, async () => {
          for (const [index, peer] of getPeers().entries()) {
            assert.equal(peer, peers[index]);
            assert.ok(peer.isActive);
            assert.equal(await peer.activate(), peer.exports);
            peer.exports.count++;
          }
          const count = peers[0].exports.count;
          assert.equal(count, peers[1].exports.count);
          console.log(id, count);
          if (id === 'fail') throw Error('step failed');
          await vscode.commands.executeCommand('type', { text: String(count) });
          if (id === 'finish') await vscode.window.showInformationMessage('total ' + count);
        }));
      }
    };
    exports.deactivate = () => {
      for (const peer of getPeers().filter(Boolean)) assert.ok(peer.isActive);
      console.log('deactivate primary');
    };
  `);
  function run(input) {
    const child = spawnSync(process.execPath, [host, root, 'step'], {
      cwd: project, input: JSON.stringify({ file: 'sample.txt', text: '', peer_folder: peer, ...input }),
      env: { ...process.env, LOCALAPPDATA: project, XDG_DATA_HOME: project }, encoding: 'utf8', timeout: 10000
    });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    const trace = child.stdout.trim().split(/\r?\n/).filter(Boolean);
    const last = trace.pop();
    assert.match(last, /^PULSE_RESULT:/);
    return { trace, result: JSON.parse(last.slice('PULSE_RESULT:'.length)) };
  }
  return { run, peer, root };
}

const start = ['activate demo.local', 'activate demo.external', 'activate demo.primary'];
const end = ['deactivate primary', 'dispose demo.external', 'dispose demo.local'];

test('eight reviewed commands share draft and peer identities, then restart with fresh exports', t => {
  const { run } = fixture(t);
  const full = run({ followup: 'step', followups: ['step', 'step', 'step', 'step', 'step', 'finish'] });
  assert.deepEqual(full.result, { ok: true, text: '12345678', message: 'total 8' });
  assert.deepEqual(full.trace, [...start, 'step 1', 'step 2', 'step 3', 'step 4', 'step 5', 'step 6', 'step 7', 'finish 8', ...end]);
  const restart = run({ followup: 'step', followups: ['finish'] });
  assert.deepEqual(restart.result, { ok: true, text: '123', message: 'total 3' });
  assert.deepEqual(restart.trace, [...start, 'step 1', 'step 2', 'finish 3', ...end]);
});

test('failure skips later commands and discards drafts before unloading both reviewed peers', t => {
  const { run } = fixture(t);
  const failed = run({ followup: 'step', followups: ['fail', 'finish'] });
  assert.deepEqual(failed.result, { ok: false, error: 'step failed' });
  assert.deepEqual(failed.trace, [...start, 'step 1', 'step 2', 'fail 3', ...end]);
  const again = run({ followup: 'step', followups: ['finish'] });
  assert.equal(again.result.message, 'total 3');
});

test('invalid sequence length, gaps and undeclared IDs fail before peer activation', t => {
  const { run } = fixture(t);
  for (const input of [
    { followup: 'step', followups: Array(7).fill('step') },
    { followups: ['finish'] }, { followup: 'step', followups: 'finish' },
    { followup: 'step', followups: [null] }, { followup: 'step', followups: [''] },
    { followup: 'undeclared', followups: ['finish'] }, { followup: 'step', followups: ['type'] }
  ]) {
    const { result, trace } = run(input);
    assert.equal(result.ok, false);
    assert.deepEqual(trace, []);
  }
});

test('a fresh review resolves the approved peer again and refuses changed or duplicate identities', t => {
  const { run, peer, root } = fixture(t);
  const input = { followup: 'step', followups: ['finish'] };
  assert.equal(run(input).result.message, 'total 3');
  const manifest = path.join(peer, 'package.json');
  const original = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  for (const [name, reason] of [['unrelated', /not a declared/], ['local', /Duplicate extension ID/]]) {
    fs.writeFileSync(manifest, JSON.stringify({ ...original, name }));
    const { result, trace } = run(input);
    assert.equal(result.ok, false);
    assert.match(result.error, reason);
    assert.deepEqual(trace, []);
  }
  fs.writeFileSync(manifest, JSON.stringify(original));
  fs.renameSync(path.join(root, 'node_modules'), path.join(root, 'removed'));
  const missing = run(input);
  assert.equal(missing.result.ok, false);
  assert.deepEqual(missing.trace, ['activate demo.external', 'activate demo.primary', 'deactivate primary', 'dispose demo.external']);
});
