const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createApi } = require('../assets/compat/api.cjs');

function setup(root = __dirname, manifest) {
  return createApi({ file: 'one.js', language: 'javascript', text: 'alpha🚀 two',
    documents: [{ file: 'two.js', text: 'second' }] }, root, manifest).api;
}

test('workspace file reads enforce the project boundary on paths and directory links', async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'pulse-api-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'project');
  const outside = path.join(temp, 'outside');
  await Promise.all([fs.mkdir(root), fs.mkdir(outside)]);
  await fs.writeFile(path.join(root, 'raw'), Buffer.from([0, 255]));
  await fs.writeFile(path.join(outside, 'other'), 'private');
  await fs.symlink(outside, path.join(root, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
  const api = setup(root);
  const { workspace, Uri, FileType } = api;
  const raw = Uri.file(path.join(root, 'raw'));
  assert.deepEqual([...(await workspace.fs.readFile(raw))], [0, 255]);
  assert.equal((await workspace.fs.stat(raw)).size, 2);
  assert.deepEqual((await workspace.fs.readDirectory(Uri.file(root))).find(([name]) => name === 'raw'), ['raw', FileType.File]);
  assert.equal(workspace.asRelativePath(raw), 'raw');
  assert.equal(workspace.getWorkspaceFolder(raw), workspace.workspaceFolders[0]);
  for (const uri of [Uri.file(path.join(outside, 'other')), Uri.file(path.join(root, 'link/other')), Uri.parse('untitled:other')]) {
    await assert.rejects(workspace.fs.readFile(uri), { code: 'NoPermissions' });
  }
  await assert.rejects(workspace.fs.readFile(Uri.file(path.join(root, 'missing'))), { code: 'FileNotFound' });
  await assert.rejects(workspace.fs.writeFile(raw, Buffer.from('replace')), { code: 'NoPermissions' });
});

test('manifest settings expose defaults and independent per-invocation configuration layers', async () => {
  const manifest = { contributes: { configuration: [{ properties: { 'sample.enabled': { default: false } } }] } };
  const api = setup(__dirname, manifest);
  const config = api.workspace.getConfiguration('sample');
  const changes = [];
  const sub = api.workspace.onDidChangeConfiguration(event => changes.push(event));
  assert.equal(config.has('enabled'), true);
  assert.equal(config.get('missing', 42), 42);
  await config.update('enabled', true, api.ConfigurationTarget.Global);
  await config.update('enabled', false, api.ConfigurationTarget.Workspace);
  assert.equal(config.inspect('enabled').globalValue, true);
  assert.equal(config.get('enabled'), false);
  sub.dispose();
  await config.update('enabled', undefined);
  assert.equal(config.get('enabled'), true);
  assert.equal(changes.length, 2);
  assert.equal(changes[0].affectsConfiguration('sample'), true);
  assert.equal(changes[0].affectsConfiguration('other'), false);
  assert.equal(setup(__dirname, manifest).workspace.getConfiguration('sample').get('enabled'), false);
});

test('change events see the complete workspace edit and report UTF-16 offsets', async () => {
  const api = setup();
  const [first, second] = api.workspace.textDocuments;
  const changes = [];
  api.workspace.onDidChangeTextDocument(event => changes.push([event, second.getText()]));
  const range = first.getWordRangeAtPosition(new api.Position(0, 9));
  assert.equal(first.getText(range), 'two');
  const edits = new api.WorkspaceEdit();
  edits.replace(first.uri, range, 'end');
  edits.insert(second.uri, new api.Position(0, 0), '!');
  assert.equal(await api.workspace.applyEdit(edits), true);
  assert.equal(changes.length, 2);
  assert.equal(changes[0][1], '!second');
  assert.deepEqual(changes[0][0].contentChanges, [{ range, rangeOffset: 8, rangeLength: 3, text: 'end' }]);
  assert.equal(first.isDirty, true);
  const selections = [];
  api.window.onDidChangeTextEditorSelection(event => selections.push(event.selections[0]));
  await api.commands.executeCommand('editor.action.selectAll');
  await api.commands.executeCommand('type', { text: '字' });
  assert.equal(first.getText(), '字');
  assert.equal(selections.at(-1).active.character, 1);
  assert.ok(selections.at(-1).isEmpty);
});

test('diagnostics flow into kind-filtered, resolved code actions and can be removed', async () => {
  const api = setup();
  const { languages, commands } = api;
  const doc = api.window.activeTextEditor.document;
  const range = doc.lineAt(0).range;
  const updates = [];
  languages.onDidChangeDiagnostics(event => updates.push(event.uris));
  const diagnostics = languages.createDiagnosticCollection('sample');
  const diagnostic = new api.Diagnostic(range, 'fix me');
  diagnostics.set(doc.uri, [diagnostic]);
  const fix = new api.CodeAction('Fix it', api.CodeActionKind.QuickFix);
  const registration = languages.registerCodeActionsProvider('javascript', {
    provideCodeActions(document, target, context) {
      assert.deepEqual(context.diagnostics, [diagnostic]);
      return [fix, new api.CodeAction('Other', api.CodeActionKind.Refactor)];
    },
    resolveCodeAction(action) { action.command = { title: 'Fix', command: 'fix' }; return action; }
  });
  assert.deepEqual(await commands.executeCommand('vscode.executeCodeActionProvider', doc.uri, range, 'quickfix', 1), [fix]);
  assert.equal(fix.command.command, 'fix');
  diagnostics.dispose();
  registration.dispose();
  assert.deepEqual(languages.getDiagnostics(), []);
  assert.deepEqual(updates, [[doc.uri], [doc.uri]]);
  assert.deepEqual(await commands.executeCommand('vscode.executeCodeActionProvider', doc.uri, range), []);
});

test('range formatters, links, highlights and code lenses dispatch to matching providers', async () => {
  const api = setup();
  const doc = api.window.activeTextEditor.document;
  const range = doc.lineAt(0).range;
  const { languages, commands } = api;
  languages.registerDocumentRangeFormattingEditProvider('*', {
    provideDocumentRangeFormattingEdits(_document, target, options) {
      return [api.TextEdit.replace(target, String(options.tabSize))];
    }
  });
  const edits = await commands.executeCommand('vscode.executeFormatRangeProvider', doc.uri, range, { tabSize: 8 });
  assert.equal(edits[0].newText, '8');
  languages.registerDocumentLinkProvider('*', {
    provideDocumentLinks: () => [new api.DocumentLink(range)],
    resolveDocumentLink(link) { link.target = doc.uri; return link; }
  });
  assert.equal((await commands.executeCommand('vscode.executeLinkProvider', doc.uri, 1))[0].target, doc.uri);
  languages.registerDocumentHighlightProvider('*', { provideDocumentHighlights: () => [new api.DocumentHighlight(range)] });
  assert.equal((await commands.executeCommand('vscode.executeDocumentHighlights', doc.uri, range.start))[0].range, range);
  languages.registerCodeLensProvider('*', { provideCodeLenses: () => [new api.CodeLens(range)] });
  assert.equal((await commands.executeCommand('vscode.executeCodeLensProvider', doc.uri))[0].range, range);
});

test('workspace file search respects scoped globs, excludes, cancellation, and result caps', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'sinus-find-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'src'));
  await fs.mkdir(path.join(root, 'generated'));
  for (const filename of ['one.js', 'src/two.js', 'generated/three.js', 'src/readme.txt']) {
    await fs.writeFile(path.join(root, filename), '');
  }
  await fs.symlink(root, path.join(root, 'src/loop'), process.platform === 'win32' ? 'junction' : 'dir');
  const { workspace, RelativePattern } = setup(root);
  const names = async (...args) => (await workspace.findFiles(...args)).map(uri => workspace.asRelativePath(uri)).sort();
  await workspace.getConfiguration('files').update('exclude', { generated: true });
  assert.deepEqual(await names('**/*.js'), ['one.js', 'src/two.js']);
  assert.deepEqual(await names('**/*.js', null), ['generated/three.js', 'one.js', 'src/two.js']);
  assert.deepEqual(await names(new RelativePattern(path.join(root, 'src'), '*.js')), ['src/two.js']);
  assert.deepEqual(await names('**/*.js', new RelativePattern(root, 'src')), ['generated/three.js', 'one.js']);
  assert.equal((await names('**/*', null, 1)).length, 1);
  assert.deepEqual(await names('**/*', null, undefined, { isCancellationRequested: true }), []);
});
