const assert = require('node:assert/strict');
const test = require('node:test');
const { createApi } = require('../assets/compat/api.cjs');

test('static panels expose inert text only with explicit approval', () => {
  const input = { file: 'first.txt', text: '' };
  assert.throws(() => createApi(input, __dirname).api.window.createWebviewPanel('demo', 'Summary', 1), /approval/);
  const { api, result } = createApi({ ...input, request_preview: true }, __dirname);
  assert.throws(() => api.window.createWebviewPanel('demo', 'Summary', 1, { enableScripts: true }), /static text/);
  const panel = api.window.createWebviewPanel('demo', 'Summary', 1, { enableScripts: false });
  panel.webview.html = '<h1>Stations</h1><p>Drift &lt; 3</p>';
  for (const html of ['<script>void 0</script>', '<img src="https://example.invalid/a">', '<b id="a">x</b>']) {
    assert.throws(() => { panel.webview.html = html; }, /basic text formatting/);
  }
  assert.deepEqual(result().preview, { title: 'Summary', text: 'Stations\nDrift < 3' });
  panel.dispose();
  assert.equal(result().preview, undefined);
});

test('reviewed browser panels return bounded HTML for separate native review', () => {
  const input = { file: 'first.txt', text: '' };
  for (const grant of [undefined, false, 'true']) {
    const { api } = createApi({ ...input, request_browser_panel: grant }, __dirname);
    assert.throws(() => api.window.createWebviewPanel('demo', 'Summary', 1), /approval/);
  }
  const { api, result } = createApi({ ...input, request_browser_panel: true }, __dirname);
  const open = (title, options) => api.window.createWebviewPanel('demo', title, 1, options);
  for (const options of [{ enableScripts: true }, { enableCommandUris: true }, { localResourceRoots: [] }]) {
    assert.throws(() => open('Summary', options));
  }
  assert.throws(() => open('é'.repeat(51)));
  const panel = open('Summary');
  assert.throws(() => open('Another'));
  panel.webview.html = 'é'.repeat(4096);
  assert.throws(() => { panel.webview.html += 'x'; }, /8 KiB/);
  const html = '<button id="go">Open</button>';
  panel.webview.html = html;
  assert.deepEqual(result().browser_panel, { title: 'Summary', html });
  assert.equal(result().preview, undefined);
  panel.dispose();
  assert.equal(result().browser_panel, undefined);
  const next = open('Another');
  assert.throws(() => { panel.webview.html = html; }, /unavailable/);
  next.dispose();
});

test('only a separately allowed empty project terminal can be requested', () => {
  const input = { file: 'first.txt', text: '' };
  const ordinary = createApi(input, __dirname);
  assert.throws(() => ordinary.api.window.createTerminal('build'), /approval/);
  const { api, result } = createApi({ ...input, request_terminal: true }, __dirname);
  for (const options of [{ shellPath: 'tool' }, { name: 'build', env: {} }, { name: 'build', cwd: '/' }]) {
    assert.throws(() => api.window.createTerminal(options), /default project shell/);
  }
  assert.throws(() => api.window.createTerminal('build', 'tool'), /one default/);
  const terminal = api.window.createTerminal({ name: 'build' });
  assert.throws(() => terminal.sendText('anything'), /unsupported/);
  assert.throws(() => api.window.createTerminal(), /one default/);
  assert.equal(result().open_terminal, true);
  terminal.dispose();
  assert.equal(result().open_terminal, undefined);
});

test('closed project documents stage a reviewed draft and preserve the original file', async t => {
  const fs = require('node:fs/promises');
  const path = require('node:path');
  const root = await fs.realpath(await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'sinus-draft-')));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'second.txt');
  await fs.writeFile(file, 'before');
  const input = { file: 'first.txt', text: 'first', documents: [] };
  const ordinary = createApi(input, root).api;
  await assert.rejects(ordinary.workspace.openTextDocument(file), /not open/);
  const { api, result } = createApi({ ...input, review_closed_files: true }, root);
  const [one, two] = await Promise.all([api.workspace.openTextDocument(file), api.workspace.openTextDocument(file)]);
  assert.equal(one, two);
  const edit = new api.WorkspaceEdit();
  edit.replace(one.uri, new api.Range(0, 0, 0, 6), 'after');
  assert.equal(await api.workspace.applyEdit(edit), true);
  const original = await fs.stat(file, { bigint: true });
  assert.deepEqual(result().closed_edits, [{ file, original: 'before', text: 'after', identity: original.dev + '-0-' + original.ino }]);
  assert.equal(await fs.readFile(file, 'utf8'), 'before');
  await assert.rejects(api.workspace.openTextDocument(path.join(root, '..', 'outside.txt')));
  const bad = path.join(root, 'invalid.txt');
  await fs.writeFile(bad, Buffer.from([0xff]));
  await assert.rejects(api.workspace.openTextDocument(bad));
});

function setup() {
  const { api } = createApi({ file: 'draft.txt', text: '🚀one\r\ntwo\r\nthree', caret: 7 }, __dirname);
  const editor = api.window.activeTextEditor;
  return { api, editor, uri: editor.document.uri, edits: new api.WorkspaceEdit() };
}

function multipleBuffers() {
  return createApi({
    file: 'draft.txt', text: '🚀one', caret: 4,
    documents: [
      { file: 'sub/second.md', text: 'a\r\nb', language: 'markdown' },
      { file: 'third.txt', text: 'same' }
    ]
  }, __dirname);
}

test('commands can open supplied buffers and return changes using their original filenames', async () => {
  const { api, result } = multipleBuffers();
  const { workspace } = api;
  const [active, second, third] = workspace.textDocuments;
  assert.equal(await workspace.openTextDocument('sub/second.md'), second);
  assert.equal(await workspace.openTextDocument(third.uri), third);
  assert.equal(second.languageId, 'markdown');
  assert.equal(third.languageId, 'plaintext');
  await assert.rejects(workspace.openTextDocument(__filename), /not open/);
  await assert.rejects(workspace.openTextDocument(api.Uri.parse('untitled:other')), /not open/);
  api.commands.registerCommand('test.change', async () => {
    const edits = new api.WorkspaceEdit();
    edits.replace(active.uri, new api.Range(0, 0, 0, 2), 'X');
    edits.insert(second.uri, new api.Position(1, 1), '\nend');
    edits.replace(third.uri, new api.Range(0, 0, 0, 4), 'same');
    return workspace.applyEdit(edits);
  });
  assert.equal(await api.commands.executeCommand('test.change'), true);
  assert.deepEqual(api.window.activeTextEditor.selection.active, new api.Position(0, 1));
  assert.equal(second.getText(), 'a\r\nb\r\nend');
  assert.equal(second.version, 2);
  assert.deepEqual(result(), {
    ok: true, text: 'Xone', message: '', edits: [{ file: 'sub/second.md', text: 'a\r\nb\r\nend' }]
  });
  const revert = new api.WorkspaceEdit();
  revert.delete(second.uri, new api.Range(1, 1, 2, 3));
  assert.equal(await workspace.applyEdit(revert), true);
  assert.deepEqual(result().edits, []);
});

test('failure on a later buffer preserves every document, version and selection', async () => {
  const { api, result } = multipleBuffers();
  const [active, second] = api.workspace.textDocuments;
  const editor = api.window.activeTextEditor;
  const selection = editor.selection;
  const range = new api.Range(0, 0, 0, 1);
  for (const invalid of [
    [new api.TextEdit(new api.Range(0, 0, 5, 0), '')],
    [new api.TextEdit(new api.Range(0, 0, 0, 2), '')],
    [new api.TextEdit(range, 'a'), new api.TextEdit(range, 'b')],
    [{ range, newText: '', newEol: 1 }],
    [{ range, snippet: {} }]
  ]) {
    const edits = new api.WorkspaceEdit();
    edits.insert(active.uri, selection.active, '!');
    edits.set(second.uri, invalid);
    assert.equal(await api.workspace.applyEdit(edits), false);
    assert.equal(active.version, 1);
    assert.equal(second.version, 1);
    assert.equal(second.getText(), 'a\r\nb');
    assert.equal(editor.selection, selection);
    assert.deepEqual(result(), { ok: true, text: '🚀one', message: '', edits: [] });
  }
});

test('workspace edits apply together against the unsaved UTF-16 document', async () => {
  const { api, editor, uri, edits } = setup();
  edits.delete(uri, new api.Range(2, 0, 2, 5));
  edits.replace(api.Uri.parse(uri.toString()), new api.Range(0, 2, 0, 5), '1\nmore');
  edits.insert(uri, new api.Position(1, 0), '+');
  edits.insert(uri, new api.Position(1, 0), 'x');
  assert.equal(edits.size, 1);
  assert.equal(await api.workspace.applyEdit(edits), true);
  assert.equal(editor.document.getText(), '🚀1\r\nmore\r\n+xtwo\r\n');
  assert.equal(editor.document.version, 2);
  assert.deepEqual(editor.selection.active, new api.Position(1, 4));
});

test('set replaces previous edits for a resource and empty batches preserve version', async () => {
  const { api, editor, uri, edits } = setup();
  edits.delete(uri, new api.Range(0, 0, 0, 2));
  const replacement = api.TextEdit.replace(new api.Range(1, 0, 1, 3), 'TWO');
  edits.set(uri, [replacement]);
  assert.deepEqual(edits.entries(), [[uri, [replacement]]]);
  assert.deepEqual(edits.get(uri), [replacement]);
  assert.equal(await api.workspace.applyEdit(edits), true);
  assert.equal(editor.document.getText(), '🚀one\r\nTWO\r\nthree');
  edits.set(uri, []);
  assert.equal(edits.has(uri), false);
  assert.equal(await api.workspace.applyEdit(edits), true);
  assert.equal(editor.document.version, 2);
});

test('a different file, a non-file URI, or an overlapping edit rejects the entire batch', async () => {
  for (const target of ['other file', 'non-file', 'overlap']) {
    const { api, editor, uri, edits } = setup();
    edits.delete(uri, new api.Range(0, 2, 0, 5));
    const resource = target === 'other file' ? api.Uri.joinPath(api.workspace.workspaceFolders[0].uri, 'other.txt')
      : target === 'non-file' ? api.Uri.parse('untitled:draft.txt') : uri;
    edits.insert(resource, new api.Position(0, 3), '!');
    const selection = editor.selection;
    assert.equal(await api.workspace.applyEdit(edits), false, target);
    assert.equal(editor.document.getText(), '🚀one\r\ntwo\r\nthree');
    assert.equal(editor.document.version, 1);
    assert.equal(editor.selection, selection);
  }
});
