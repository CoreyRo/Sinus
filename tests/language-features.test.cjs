const assert = require('node:assert/strict');
const test = require('node:test');
const { createApi } = require('../assets/compat/api.cjs');

function setup() {
  const { api } = createApi({ file: 'index.js', text: 'foo()', language: 'javascript', caret: 1 }, __dirname);
  const document = api.window.activeTextEditor.document;
  const query = (feature, ...args) => api.commands.executeCommand('vscode.execute' + feature + 'Provider', document.uri, ...args);
  return { api, languages: api.languages, document, query, position: new api.Position(0, 1) };
}

test('provider queries select the supplied tab by URI for concurrent requests and formatting', async () => {
  const { api } = createApi({
    file: 'first.js', language: 'javascript', text: 'a',
    documents: [{ file: 'second.md', language: 'markdown', text: '# Unsaved' }]
  }, __dirname);
  const [active, second] = api.workspace.textDocuments;
  const end = new api.Position(99, 99);
  for (const language of ['javascript', 'markdown']) {
    api.languages.registerHoverProvider(language, {
      async provideHover(doc, at) {
        await Promise.resolve();
        return new api.Hover(language + ':' + doc.getText(), new api.Range(at, at));
      }
    });
  }
  const query = (command, ...args) => api.commands.executeCommand('vscode.execute' + command + 'Provider', ...args);
  const [[firstHover], [secondHover]] = await Promise.all([
    query('Hover', active.uri, end), query('Hover', second.uri, end)
  ]);
  assert.deepEqual(firstHover.contents, ['javascript:a']);
  assert.deepEqual(secondHover.contents, ['markdown:# Unsaved']);
  assert.deepEqual(secondHover.range.end, new api.Position(0, 9));
  api.languages.registerDocumentFormattingEditProvider('markdown', {
    provideDocumentFormattingEdits(doc) { return [api.TextEdit.replace(doc.lineAt(0).range, '# Formatted')]; }
  });
  const edits = await query('FormatDocument', second.uri);
  assert.equal(edits[0].newText, '# Formatted');
  assert.equal(second.getText(), '# Unsaved');
  assert.equal(api.window.activeTextEditor.document, active);
  await assert.rejects(query('FormatDocument', api.Uri.file(__filename)), /not open/);
});

for (const feature of ['Declaration', 'Implementation', 'TypeDefinition']) {
  test(feature + ' queries only matching providers and returns locations and links', async () => {
    const { api, languages, document, query, position } = setup();
    const register = languages['register' + feature + 'Provider'];
    const method = 'provide' + feature;
    const range = document.lineAt(0).range;
    const location = new api.Location(document.uri, range);
    const link = { targetUri: document.uri, targetRange: range, targetSelectionRange: range };
    const calls = [];
    register('ruby', { [method]() { calls.push('wrong language'); } });
    register('*', { async [method]() { return [link]; } });
    const disposable = register('javascript', {
      [method](doc, at, token) {
        calls.push([doc.uri.toString(), at.line, at.character, token.isCancellationRequested]);
        return location;
      }
    });
    assert.deepEqual(await query(feature, position), [location, link]);
    assert.deepEqual(calls, [[document.uri.toString(), 0, 1, false]]);
    disposable.dispose();
    assert.deepEqual(await query(feature, position), [link]);
    await assert.rejects(api.commands.executeCommand('vscode.execute' + feature + 'Provider',
      api.Uri.parse('untitled:closed'), position), /not open/);
  });
}

test('definitions aggregate single locations and links from matching providers', async () => {
  const { api, languages, document, query, position } = setup();
  const range = new api.Range(0, 0, 0, 3);
  const location = new api.Location(document.uri, range);
  const link = { targetUri: document.uri, targetRange: range, targetSelectionRange: range };
  languages.registerDefinitionProvider('*', { provideDefinition: () => [link] });
  languages.registerDefinitionProvider('ruby', { provideDefinition: () => link });
  languages.registerDefinitionProvider('javascript', { provideDefinition() { throw Error('unavailable'); } });
  const registration = languages.registerDefinitionProvider('javascript', { provideDefinition: () => location });
  assert.deepEqual(await query('Definition', position), [location, link]);
  registration.dispose();
  assert.deepEqual(await query('Definition', position), [link]);
});

test('reference requests include declarations and disposal cancels in-flight work', async () => {
  const { languages, document, query, position } = setup();
  let cancelled = false;
  let seen;
  const registration = languages.registerReferenceProvider('*', {
    provideReferences(doc, at, context, token) {
      seen = [doc, at, context, token.isCancellationRequested];
      token.onCancellationRequested(() => {
        cancelled = token.isCancellationRequested;
      });
      return new Promise(() => {});
    }
  });
  const request = query('Reference', position);
  assert.deepEqual(seen, [document, position, { includeDeclaration: true }, false]);
  registration.dispose();
  assert.deepEqual(await request, []);
  assert.equal(cancelled, true);
});

test('document symbol query preserves hierarchy and supports symbol information', async () => {
  const { api, languages, document, query } = setup();
  const range = document.lineAt(0).range;
  const symbol = new api.DocumentSymbol('foo', '', api.SymbolKind.Function, range, range);
  symbol.children.push(new api.DocumentSymbol('x', '', api.SymbolKind.Variable, range, range));
  const flat = new api.SymbolInformation('foo', api.SymbolKind.Function, '', new api.Location(document.uri, range));
  languages.registerDocumentSymbolProvider('*', { provideDocumentSymbols: () => [flat] });
  languages.registerDocumentSymbolProvider('javascript', { provideDocumentSymbols: () => [symbol] });
  assert.deepEqual(await query('DocumentSymbol'), [symbol, flat]);
  await assert.rejects(api.commands.executeCommand('vscode.executeDocumentSymbolProvider', api.Uri.parse('untitled:test')), /not open/);
});

test('rename prepares the position, tries matching providers in order and returns unapplied edits', async () => {
  const { api, languages, document, query, position } = setup();
  const trace = [];
  languages.registerRenameProvider('javascript', {
    prepareRename() { trace.push('declined'); },
    provideRenameEdits() { throw Error('cannot rename'); }
  });
  languages.registerRenameProvider('*', {
    prepareRename(doc, at) {
      trace.push(doc === document && at.isEqual(position));
      return new api.Range(0, 0, 0, 3);
    },
    provideRenameEdits(doc, at, name) {
      const edit = new api.WorkspaceEdit();
      edit.replace(doc.uri, new api.Range(0, 0, 0, 3), name);
      return edit;
    }
  });
  const edits = await query('DocumentRename', position, 'bar');
  assert.deepEqual(trace, ['declined', true]);
  assert.equal(document.getText(), 'foo()');
  assert.equal(await api.workspace.applyEdit(edits), true);
  assert.equal(document.getText(), 'bar()');
});

test('signature help command supplies invocation context and falls back after an unavailable provider', async () => {
  const { api, languages, query, position } = setup();
  const help = new api.SignatureHelp();
  const info = new api.SignatureInformation('foo(arg)');
  info.parameters.push(new api.ParameterInformation('arg'));
  help.signatures.push(info);
  let context;
  const registration = languages.registerSignatureHelpProvider('*', {
    provideSignatureHelp(doc, at, token, supplied) { context = supplied; return help; }
  }, { triggerCharacters: ['('], retriggerCharacters: [','] });
  languages.registerSignatureHelpProvider('javascript', { provideSignatureHelp() { throw Error('unavailable'); } }, '(');
  assert.equal(await query('SignatureHelp', position, '('), help);
  assert.deepEqual(context, { triggerKind: api.SignatureHelpTriggerKind.Invoke, triggerCharacter: '(', isRetrigger: false });
  registration.dispose();
  assert.equal(await query('SignatureHelp', position), undefined);
});
