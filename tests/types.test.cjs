'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createApi } = require('../assets/compat/api.cjs');

const { api } = createApi({ file: 'main.js', text: 'run()', language: 'javascript', caret: 0 }, __dirname);
const uri = api.window.activeTextEditor.document.uri;
const range = new api.Range(0, 0, 0, 5);

test('extensions see the Sinus application name', () => {
  assert.equal(api.env.appName, 'Sinus');
});

test('symbol locations support positions, selections and both symbol constructors', () => {
  const position = new api.Position(0, 1);
  const point = new api.Location(uri, position);
  assert.equal(point.range.isEmpty, true);
  assert.equal(point.range.start, position);
  const selection = new api.Selection(0, 3, 0, 0);
  const location = new api.Location(uri, selection);
  const symbol = new api.SymbolInformation('run', api.SymbolKind.Function, 'App', location);
  assert.equal(symbol.location, location);
  assert.equal(symbol.location.range, selection);
  assert.equal(symbol.kind, 11);
  assert.deepEqual(new api.SymbolInformation('run', symbol.kind, selection, uri, 'App'), symbol);
  assert.equal(new api.SymbolInformation('run', symbol.kind, range).location.range, range);
});

test('document symbols validate selection bounds and own independent child arrays', () => {
  const parent = new api.DocumentSymbol('App', '', api.SymbolKind.Class, range, range);
  const child = new api.DocumentSymbol('run', '()', api.SymbolKind.Method, range, new api.Range(0, 0, 0, 3));
  parent.children.push(child);
  assert.deepEqual(child.children, []);
  assert.throws(() => new api.DocumentSymbol('bad', '', 0, range, new api.Range(0, 4, 0, 6)), /selection range/i);
});

test('signature help keeps Markdown and label offsets intact', () => {
  const help = new api.SignatureHelp();
  const docs = new api.MarkdownString('**argument**');
  const signature = new api.SignatureInformation('run(x)', docs);
  signature.parameters.push(new api.ParameterInformation([4, 5], docs));
  help.signatures.push(signature);
  assert.equal(help.activeParameter, 0);
  assert.equal(help.signatures[help.activeSignature].documentation, docs);
  assert.deepEqual(signature.parameters[0].label, [4, 5]);
  assert.equal(signature.parameters[0].documentation, docs);
  assert.deepEqual(new api.SignatureHelp().signatures, []);
  assert.equal(api.SignatureHelpTriggerKind.TriggerCharacter, 2);
});

test('event subscriptions bind receivers and support individual and emitter disposal', () => {
  const emitter = new api.EventEmitter();
  const subscribe = emitter.event;
  const values = [];
  const subscriptions = [];
  const first = subscribe(values.push, values, subscriptions);
  assert.equal(subscriptions[0], first);
  assert.ok(first instanceof api.Disposable);
  subscribe(values.push, values);
  emitter.fire(1);
  first.dispose();
  first.dispose();
  emitter.fire(2);
  emitter.dispose();
  emitter.fire(3);
  assert.deepEqual(values, [1, 1, 2]);
});

test('cancellation fires once, updates the retained token and schedules late listeners', async () => {
  const source = new api.CancellationTokenSource();
  const token = source.token;
  const states = [];
  token.onCancellationRequested(() => states.push(token.isCancellationRequested));
  assert.equal(token.isCancellationRequested, false);
  source.cancel();
  source.cancel();
  assert.deepEqual(states, [true]);
  token.onCancellationRequested(() => states.push('removed')).dispose();
  await new Promise(resolve => {
    token.onCancellationRequested(resolve);
    assert.equal(token.isCancellationRequested, true);
  });
  assert.deepEqual(states, [true]);
  source.dispose();
  const other = new api.CancellationTokenSource();
  other.dispose();
  other.cancel();
  assert.equal(other.token.isCancellationRequested, false);
});

test('diagnostics default to errors and preserve explicit severities', () => {
  const diagnostic = new api.Diagnostic(range, 'Unknown function');
  assert.equal(diagnostic.range, range);
  assert.equal(diagnostic.severity, api.DiagnosticSeverity.Error);
  assert.equal(new api.Diagnostic(range, 'Unused', api.DiagnosticSeverity.Hint).severity, 3);
});
