'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const host = path.resolve(__dirname, '../assets/compat/host.cjs');

function invoke(t, manifest, files) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse esm # café '));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const root = path.join(project, 'extension');
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(manifest));
  for (const [name, source] of Object.entries(files)) fs.writeFileSync(path.join(root, name), source);
  const child = spawnSync(process.execPath, [host, root, 'run'], {
    cwd: project,
    input: JSON.stringify({ file: path.join(project, 'sample.txt'), text: 'abc', caret: 0, anchor: 0 }),
    encoding: 'utf8',
    timeout: 10000
  });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  const line = child.stdout.trimEnd().split(/\r?\n/).pop();
  assert.match(line, /^PULSE_RESULT:/);
  return JSON.parse(line.slice('PULSE_RESULT:'.length));
}

test('mjs supports top-level await, default, named, namespace and dynamic vscode imports', t => {
  const result = invoke(t, { main: './main.mjs' }, {
    'main.mjs': `
      import vscode, { commands } from 'vscode';
      import { append } from './helper.mjs';
      import common from './common.cjs';
      const dynamic = await import('vscode');
      export function activate() {
        if (common !== vscode || dynamic.commands !== commands) throw new Error('different API');
        commands.registerCommand('run', append);
      }
    `,
    'common.cjs': "module.exports = require('vscode');",
    'helper.mjs': `
      import * as vscode from 'vscode';
      export async function append() {
        const editor = vscode.window.activeTextEditor;
        await editor.edit(edit => edit.insert(new vscode.Position(0, 3), '!'));
      }
    `
  });
  assert.deepEqual(result, { ok: true, text: 'abc!', message: '' });
});

test('module packages resolve extensionless js entries and default activation objects', t => {
  const result = invoke(t, { main: './main', type: 'module' }, {
    'main.js': `
      import { commands, window } from 'vscode';
      export default {
        activate() { commands.registerCommand('run', () => window.showInformationMessage('ready')); }
      };
    `
  });
  assert.deepEqual(result, { ok: true, text: 'abc', message: 'ready' });
});

test('explicit cjs overrides module package type', t => {
  const result = invoke(t, { main: './main.cjs', type: 'module' }, {
    'main.cjs': "exports.activate = () => require('vscode').commands.registerCommand('run', () => {});"
  });
  assert.equal(result.ok, true, result.error);
});

test('module entries outside the reviewed folder are rejected before evaluation', t => {
  const result = invoke(t, { main: '../outside.mjs' }, { '../outside.mjs': "throw new Error('evaluated');" });
  assert.equal(result.ok, false);
  assert.match(result.error, /inside its extension directory/);
});

test('module import failures reach the host response', t => {
  const result = invoke(t, { main: 'main.mjs' }, { 'main.mjs': "import './missing.mjs';" });
  assert.equal(result.ok, false);
  assert.match(result.error, /missing\.mjs/);
});
