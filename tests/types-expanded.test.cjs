'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createApi } = require('../assets/compat/api.cjs');

const { api } = createApi({ file: 'main.js', text: 'run()', language: 'javascript', caret: 0 }, __dirname);
const { uri } = api.window.activeTextEditor.document;
const range = new api.Range(0, 0, 0, 3);

test('completion snippets escape literal text and share numbering with nested placeholders', () => {
  const item = new api.CompletionItem('run', api.CompletionItemKind.Snippet);
  item.insertText = new api.SnippetString('run(')
    .appendPlaceholder(inner => inner.appendText('$x}').appendTabstop())
    .appendText(', ')
    .appendChoice(['a,b', 'x|y'])
    .appendText(')')
    .appendTabstop(0);
  assert.equal(item.insertText.value, 'run(${1:\\$x\\}$2}, ${3|a\\,b,x\\|y|})$0');
  const snippet = new api.SnippetString().appendVariable('NAME', inner => inner.appendPlaceholder('user'));
  assert.equal(snippet.appendVariable('DATE').appendTabstop().value, '${NAME:${1:user}}${DATE}$2');
});

test('code action kinds use whole dotted segments and support custom descendants', () => {
  const kind = api.CodeActionKind;
  const custom = kind.SourceFixAll.append('eslint');
  assert.equal(custom.value, 'source.fixAll.eslint');
  assert.ok(kind.Empty.contains(custom));
  assert.ok(kind.Source.contains(custom));
  assert.ok(custom.contains(custom));
  assert.ok(custom.intersects(kind.Source));
  assert.equal(custom.contains(kind.Source), false);
  assert.equal(kind.SourceFixAll.intersects(kind.Source.append('fixAllElse')), false);
  assert.equal(kind.Empty.append('quickfix').value, 'quickfix');
  assert.equal(new api.CodeAction('Extract', kind.RefactorExtract).kind.value, 'refactor.extract');
  assert.equal(api.CodeActionTriggerKind.Invoke, 1);
});

test('lenses resolve on assignment and provider results retain ranges, URIs and diagnostics', () => {
  const lens = new api.CodeLens(range);
  assert.equal(lens.isResolved, false);
  lens.command = { title: 'Run', command: 'demo.run' };
  assert.equal(lens.isResolved, true);
  assert.equal(new api.DocumentLink(range, uri).target, uri);
  assert.equal(new api.DocumentHighlight(range).kind, api.DocumentHighlightKind.Text);
  assert.equal(new api.DocumentHighlight(range, api.DocumentHighlightKind.Write).kind, 2);
  const diagnostic = new api.Diagnostic(range, 'Unused', api.DiagnosticSeverity.Hint);
  diagnostic.tags = [api.DiagnosticTag.Unnecessary];
  diagnostic.relatedInformation = [new api.DiagnosticRelatedInformation(new api.Location(uri, range), 'Declared here')];
  assert.equal(diagnostic.relatedInformation[0].location.range, range);
  assert.deepEqual(diagnostic.tags, [1]);
});

test('events preserve listener identity and receiver and respect disposal during delivery', () => {
  const emitter = new api.EventEmitter();
  const received = [];
  const subscriptions = [];
  emitter.event(function (value) {
    this.push(value);
    second.dispose();
  }, received, subscriptions);
  const second = emitter.event(received.push, received);
  emitter.fire(1);
  subscriptions[0].dispose();
  emitter.fire(2);
  emitter.dispose();
  emitter.event(received.push, received);
  emitter.fire(3);
  assert.deepEqual(received, [1]);
});

test('workspace constants and file errors identify missing resources and permission failures', () => {
  assert.equal(api.FileType.SymbolicLink | api.FileType.Directory, 66);
  assert.equal(api.ConfigurationTarget.WorkspaceFolder, 3);
  for (const code of ['FileNotFound', 'FileExists', 'FileNotADirectory', 'FileIsADirectory', 'NoPermissions', 'Unavailable']) {
    const error = api.FileSystemError[code](uri);
    assert.ok(error instanceof Error);
    assert.ok(error instanceof api.FileSystemError);
    assert.equal(error.code, code);
    assert.ok(error.message.includes('main.js'));
  }
  assert.equal(api.FileSystemError.NoPermissions('read only').message, 'read only');
});
