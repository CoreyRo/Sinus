const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const host = path.resolve(__dirname, '../assets/compat/host.cjs');
const extension = path.resolve(__dirname, '../examples/vscode-command');
const manifest = require('../examples/vscode-command/package.json');
const uppercase = manifest.contributes.commands[0].command;

function runCommand(t, text, caret, anchor, command = uppercase, folder = extension, language = 'plaintext') {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse project '));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const file = path.join(project, 'café notes.txt');
  const saved = 'Original on disk\r\n';
  fs.writeFileSync(file, saved);

  const result = spawnSync(process.execPath, [host, folder, command], {
    cwd: project,
    input: JSON.stringify({ file, text, caret, anchor, language }),
    encoding: 'utf8',
    timeout: 10000
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(file, 'utf8'), saved);
  const lastLine = result.stdout.trimEnd().split(/\r?\n/).pop();
  assert.match(lastLine, /^PULSE_RESULT:/);
  return JSON.parse(lastLine.slice('PULSE_RESULT:'.length));
}

test('the command host refuses standalone browser JavaScript before module loading', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-browser-entry-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ browser: './browser.js' }));
  fs.writeFileSync(path.join(folder, 'browser.js'), 'throw new Error("fixture module loaded");');
  const response = runCommand(t, '', 0, 0, 'demo.open', folder);
  assert.equal(response.ok, false);
  assert.match(response.error, /Browser-only JavaScript requires an isolated browser runtime/);
});

test('uppercase a reversed selection using UTF-8 byte offsets in the unsaved buffer', t => {
  const prefix = 'first\r\n🚀 café ';
  const selection = 'straße';
  const text = prefix + selection + ' left alone';
  const result = runCommand(t, text, Buffer.byteLength(prefix), Buffer.byteLength(prefix + selection));
  assert.equal(result.ok, true, result.error);
  assert.equal(result.text, prefix + 'STRASSE left alone');
  assert.equal(result.message, 'Uppercased selection.');
});

test('an empty selection edits only the current line and preserves CRLF', t => {
  const text = 'before\r\nélève 🚀\r\nafter';
  const caret = Buffer.byteLength('before\r\né');
  const result = runCommand(t, text, caret, caret);
  assert.equal(result.ok, true, result.error);
  assert.equal(result.text, 'before\r\nÉLÈVE 🚀\r\nafter');
  assert.equal(result.message, 'Uppercased line.');
});

test('an unknown command returns a protocol error', t => {
  const result = runCommand(t, 'unchanged', 0, 0, 'vscode-command.missing');
  assert.equal(result.ok, false);
  assert.match(result.error, /command/i);
});

test('bundled sort command sorts only selected lines and preserves the CRLF boundary', t => {
  const selected = 'pear\r\napple\r\n';
  const result = runCommand(t, selected + 'aardvark\r\n', selected.length, 0, 'vscode-sort-lines.sort',
    path.resolve(__dirname, '../examples/vscode-sort-lines'));
  assert.equal(result.ok, true, result.error);
  assert.equal(result.text, 'apple\r\npear\r\naardvark\r\n');
});

test('bundled formatter trims JavaScript and declines a different language', t => {
  const folder = path.resolve(__dirname, '../examples/vscode-formatter');
  const text = 'one  \r\ntwo\t\r\n';
  const result = runCommand(t, text, 0, 0, 'editor.action.formatDocument', folder, 'javascript');
  assert.equal(result.ok, true, result.error);
  assert.equal(result.text, 'one\r\ntwo\r\n');
  const declined = runCommand(t, text, 0, 0, 'editor.action.formatDocument', folder);
  assert.equal(declined.ok, false);
  assert.match(declined.error, /No formatter registered for plaintext/);
});
