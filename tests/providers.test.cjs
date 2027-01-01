const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { createApi } = require('../assets/compat/api.cjs');

function setup() {
  // Globs see the full document path. Give this in-memory workspace a stable root.
  const root = path.join(path.parse(__dirname).root, 'provider-fixture');
  const { api } = createApi({ file: 'src/main.js', text: '🚀  \r\nend', language: 'javascript', caret: 4 }, root);
  const editor = api.window.activeTextEditor;
  return { api, editor, document: editor.document, execute: api.commands.executeCommand };
}

test('selectors score schemes, language alternatives and relative glob patterns', () => {
  const { api, document } = setup();
  const pattern = new api.RelativePattern(api.workspace.workspaceFolders[0], 'src/*.{js,ts}');
  const match = selector => api.languages.match(selector, document);
  assert.equal(match(['ruby', '*']), 5);
  assert.equal(match(['ruby', { scheme: 'file', pattern }]), 10);
  assert.equal(match({ scheme: 'untitled', pattern }), 0);
  assert.equal(match({ language: 'ruby', pattern: '**/*.js' }), 0);
  assert.equal(match({ language: 'javascript', notebookType: '*' }), 0);
  assert.equal(match({ pattern: '**/*.js' }), 10);
  assert.equal(match({ pattern: new api.RelativePattern(api.Uri.joinPath(document.uri, 'other'), '**/*.js') }), 0);
});

test('formatter queries return edits and the editor action applies one transaction', async () => {
  const { api, editor, document, execute } = setup();
  await assert.rejects(execute('editor.action.formatDocument'), /No formatter registered/);
  api.languages.registerDocumentFormattingEditProvider('*', { provideDocumentFormattingEdits: () => [] });
  let options;
  const registration = api.languages.registerDocumentFormattingEditProvider('javascript', {
    async provideDocumentFormattingEdits(doc, opts, token) {
      assert.equal(doc, document);
      assert.equal(token.isCancellationRequested, false);
      options = opts;
      return [api.TextEdit.delete(new api.Range(0, 2, 0, 4)), api.TextEdit.insert(new api.Position(1, 3), '\n')];
    }
  });
  const edits = await execute('vscode.executeFormatDocumentProvider', document.uri, { tabSize: 8, insertSpaces: false });
  assert.equal(options.tabSize, 8);
  assert.equal(edits.length, 2);
  assert.equal(document.version, 1);
  await execute('editor.action.formatDocument');
  assert.equal(document.getText(), '🚀\r\nend\r\n');
  assert.equal(document.version, 2);
  assert.deepEqual(editor.selection.active, new api.Position(0, 2));
  registration.dispose();
  assert.deepEqual(await execute('vscode.executeFormatDocumentProvider', document.uri), []);
  await assert.rejects(execute('vscode.executeFormatDocumentProvider', api.Uri.parse('untitled:x')), /not open/);
});

test('overlap rejects formatting without partially applying the edits', async () => {
  const { api, document, execute } = setup();
  const edit = api.TextEdit.delete(document.lineAt(0).range);
  api.languages.registerDocumentFormattingEditProvider('*', { provideDocumentFormattingEdits: () => [edit, edit] });
  await assert.rejects(execute('editor.action.formatDocument'), /overlapping/);
  assert.equal(document.version, 1);
});

test('hover aggregates successful matching providers and skips disposed registrations', async () => {
  const { api, document, execute } = setup();
  const expected = new api.Hover(new api.MarkdownString().appendMarkdown('**rocket**'), document.lineAt(0).range);
  const registration = api.languages.registerHoverProvider('javascript', { provideHover(doc, position) {
    assert.equal(doc, document);
    assert.deepEqual(position, new api.Position(0, 2));
    return expected;
  } });
  api.languages.registerHoverProvider('*', { provideHover() { throw new Error('failed'); } });
  const query = () => execute('vscode.executeHoverProvider', document.uri, new api.Position(0, 2));
  assert.deepEqual(await query(), [expected]);
  registration.dispose();
  assert.deepEqual(await query(), []);
});

test('completion handles trigger characters, score fallback, list results and bounded resolution', async () => {
  const { api, document, execute } = setup();
  const kind = api.CompletionItemKind.Function;
  let context;
  api.languages.registerCompletionItemProvider('*', { provideCompletionItems: () => [new api.CompletionItem('fallback')] });
  const registration = api.languages.registerCompletionItemProvider('javascript', {
    provideCompletionItems(doc, position, token, ctx) {
      context = ctx;
      return new api.CompletionList(['first', 'second'].map(name => new api.CompletionItem(name, kind)), true);
    },
    resolveCompletionItem(item) { item.detail = 'resolved'; return item; }
  }, '.');
  const query = character => execute('vscode.executeCompletionItemProvider', document.uri, new api.Position(0, 2), character, 1);
  const list = await query('.');
  assert.ok(list instanceof api.CompletionList);
  assert.equal(list.isIncomplete, true);
  assert.deepEqual(list.items.map(item => [item.label, item.detail]), [['first', 'resolved'], ['second', undefined]]);
  assert.deepEqual(context, { triggerKind: api.CompletionTriggerKind.TriggerCharacter, triggerCharacter: '.' });
  assert.deepEqual((await query(':')).items, []);
  await query();
  assert.equal(context.triggerKind, api.CompletionTriggerKind.Invoke);
  registration.dispose();
  api.languages.registerCompletionItemProvider('javascript', { provideCompletionItems: () => [] });
  assert.deepEqual((await query()).items.map(item => item.label), ['fallback']);
});
