'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

if (process.argv.length !== 3) throw Error('Pass the installed sinus-webview executable path.');
const helper = path.resolve(process.argv[2]);
function render(request) {
  return JSON.parse(execFileSync(helper, [], {
    input: JSON.stringify(request) + '\n', encoding: 'utf8', timeout: 5000, maxBuffer: 65536
  }));
}

const response = render({
  version: 1, kind: 'panel', entry: 'index.html',
  source: '<p>Hello</p><button id="toggle">Toggle</button>', events: ['toggle']
});
assert.equal(response.version, 1);
assert.equal(response.ok, true);
assert.ok(response.nodes.some(node => node.tag === 'text' && node.text === 'Hello'));
assert.ok(response.nodes.some(node => node.tag === 'button' && node.id === 'toggle' && node.text === 'Toggle [on]'));
const activation = render({
  version: 1, kind: 'browser', entry: 'browser.js', command: 'sample.open', events: [],
  source: "const vscode=require('vscode');exports.activate=function(ctx){vscode.commands.registerCommand('sample.open',()=>vscode.window.showInformationMessage('Ready'));};"
});
assert.equal(activation.version, 1);
assert.equal(activation.ok, true);
assert.deepEqual(activation.nodes.map(({ tag, text }) => [tag, text]), [['text', 'Ready']]);
console.log('Installed helper rendered the panel event and ran the synthetic browser.js command.');
