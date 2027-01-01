'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

function fixture(t, source, main = './main.cjs', files = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse context '));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'extension');
  const profile = path.join(base, 'profile');
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({
    main, publisher: 'Example', name: 'test-extension'
  }));
  for (const [name, contents] of Object.entries({ [main]: source, ...files })) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, contents);
  }
  return function run(command, project = 'project') {
    const cwd = path.join(base, project);
    fs.mkdirSync(cwd, { recursive: true });
    const child = spawnSync(process.execPath, [path.resolve(__dirname, '../assets/compat/host.cjs'), root, command], {
      cwd, env: { ...process.env, LOCALAPPDATA: profile, XDG_DATA_HOME: profile },
      input: JSON.stringify({ file: path.join(cwd, 'a.txt'), text: 'abc', caret: 0, anchor: 0 }),
      encoding: 'utf8', timeout: 10000
    });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    const line = child.stdout.trimEnd().split(/\r?\n/).pop();
    assert.match(line, /^PULSE_RESULT:/);
    const result = JSON.parse(line.slice('PULSE_RESULT:'.length));
    assert.equal(result.ok, true, result.error);
    return result.message;
  };
}

test('compiled js entry uses the package type of its nested output directory', t => {
  const run = fixture(t, `
    import { commands, window } from 'vscode';
    await Promise.resolve();
    export function activate() { commands.registerCommand('run', () => window.showInformationMessage('module')); }
  `, './dist/main.js', { 'dist/package.json': '{"type":"module"}' });
  assert.equal(run('run'), 'module');
});

test('extension metadata, activation exports and dynamic imports share a single extension', t => {
  const run = fixture(t, `
    const vscode = require('vscode');
    const assert = require('node:assert/strict');
    let calls = 0;
    exports.activate = async context => {
      calls++;
      const ext = context.extension;
      assert.equal(ext, vscode.extensions.getExtension('EXAMPLE.TEST-EXTENSION'));
      assert.equal(vscode.extensions.getExtension('other.extension'), undefined);
      assert.deepEqual(vscode.extensions.all, [ext]);
      assert.equal(ext.isActive, false);
      assert.equal(ext.packageJSON.publisher, 'Example');
      assert.equal(ext.extensionUri.fsPath, context.extensionPath);
      assert.equal(ext.extensionKind, vscode.ExtensionKind.UI);
      assert.equal(context.extensionMode, vscode.ExtensionMode.Production);
      const imported = await import('vscode');
      assert.equal(imported.extensions, vscode.extensions);
      vscode.commands.registerCommand('check', async () => {
        assert.equal(ext.isActive, true);
        assert.equal(await ext.activate(), ext.exports);
        assert.equal(calls, 1);
        await vscode.window.showInformationMessage(ext.exports.status);
      });
      return { status: 'active' };
    };
  `);
  assert.equal(run('check'), 'active');
});

test('extension state persists across invocations and workspace state is isolated by project', t => {
  const run = fixture(t, `
    const vscode = require('vscode');
    const assert = require('node:assert/strict');
    const path = require('node:path');
    const fs = require('node:fs');
    exports.activate = context => {
      const key = '__proto__/../weird';
      for (const prefix of ['globalStorage', 'storage', 'log']) {
        const dir = context[prefix + 'Uri'].fsPath;
        assert.equal(context[prefix + 'Path'], dir);
        assert.ok(fs.statSync(path.dirname(dir)).isDirectory());
      }
      vscode.commands.registerCommand('write', async () => {
        await context.globalState.update(key, { count: 1 });
        await context.workspaceState.update(key, false);
      });
      vscode.commands.registerCommand('read', async () => {
        await vscode.window.showInformationMessage(JSON.stringify([
          context.globalState.get(key, null), context.workspaceState.get(key, 'missing'), context.globalState.keys()
        ]));
      });
      vscode.commands.registerCommand('remove', () => context.globalState.update(key, undefined));
    };
  `);
  run('write');
  assert.deepEqual(JSON.parse(run('read')), [{ count: 1 }, false, ['__proto__/../weird']]);
  assert.deepEqual(JSON.parse(run('read', 'other')), [{ count: 1 }, 'missing', ['__proto__/../weird']]);
  run('remove');
  assert.deepEqual(JSON.parse(run('read')), [null, false, []]);
});

test('a synthetic extension command finds saved workspace files through the host', t => {
  const run = fixture(t, `
    const { workspace, commands, window, RelativePattern } = require('vscode');
    const fs = require('node:fs/promises');
    const path = require('node:path');
    exports.activate = () => commands.registerCommand('find', async () => {
      const folder = workspace.workspaceFolders[0];
      await fs.writeFile(path.join(folder.uri.fsPath, 'sample.fixture'), '');
      const found = await workspace.findFiles(new RelativePattern(folder, '*.fixture'));
      await window.showInformationMessage(found.map(uri => workspace.asRelativePath(uri)).join(','));
    });
  `);
  assert.equal(run('find'), 'sample.fixture');
});
