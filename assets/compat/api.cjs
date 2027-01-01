'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL, fileURLToPath } = require('node:url');

class Uri {
  constructor(url) { this.url = url; }
  static file(filename) { return new Uri(pathToFileURL(path.resolve(filename))); }
  static parse(value) { return new Uri(new URL(value)); }
  static joinPath(base, ...parts) {
    if (base.scheme !== 'file') throw new Error('Sinus supports Uri.joinPath for file URIs.');
    return Uri.file(path.join(base.fsPath, ...parts));
  }
  get fsPath() { return fileURLToPath(this.url); }
  get scheme() { return this.url.protocol.slice(0, -1); }
  get path() { return decodeURIComponent(this.url.pathname); }
  get authority() { return this.url.host; }
  toString() { return this.url.href; }
}

class Position {
  constructor(line, character) {
    if (![line, character].every(n => Number.isInteger(n) && n >= 0)) throw new Error('Invalid position.');
    this.line = line;
    this.character = character;
    Object.freeze(this);
  }
  compareTo(other) { return this.line - other.line || this.character - other.character; }
  isBefore(other) { return this.compareTo(other) < 0; }
  isAfter(other) { return this.compareTo(other) > 0; }
  isBeforeOrEqual(other) { return this.compareTo(other) <= 0; }
  isAfterOrEqual(other) { return this.compareTo(other) >= 0; }
  isEqual(other) { return this.compareTo(other) === 0; }
  translate(line = 0, character = 0) {
    if (typeof line === 'object') return this.translate(line.lineDelta, line.characterDelta);
    return new Position(this.line + line, this.character + character);
  }
  with(line = this.line, character = this.character) {
    if (typeof line === 'object') return this.with(line.line, line.character);
    return new Position(line, character);
  }
}

class Range {
  constructor(a, b, c, d) {
    const first = typeof a === 'number' ? new Position(a, b) : a;
    const last = typeof a === 'number' ? new Position(c, d) : b;
    [this.start, this.end] = first.isAfter(last) ? [last, first] : [first, last];
  }
  get isEmpty() { return this.start.isEqual(this.end); }
  get isSingleLine() { return this.start.line === this.end.line; }
  isEqual(other) { return this.start.isEqual(other.start) && this.end.isEqual(other.end); }
  intersection(other) {
    const start = this.start.isAfter(other.start) ? this.start : other.start;
    const end = this.end.isBefore(other.end) ? this.end : other.end;
    return start.isAfter(end) ? undefined : new Range(start, end);
  }
  union(other) {
    return new Range(this.start.isBefore(other.start) ? this.start : other.start,
      this.end.isAfter(other.end) ? this.end : other.end);
  }
  contains(value) {
    if (value instanceof Range) return this.contains(value.start) && this.contains(value.end);
    return this.start.isBeforeOrEqual(value) && this.end.isAfterOrEqual(value);
  }
}

class Selection extends Range {
  constructor(a, b, c, d) {
    super(a, b, c, d);
    this.anchor = typeof a === 'number' ? new Position(a, b) : a;
    this.active = typeof a === 'number' ? new Position(c, d) : b;
  }
  get isReversed() { return this.active.isBefore(this.anchor); }
}

class Disposable {
  constructor(callback) { this.callback = callback; }
  dispose() {
    const callback = this.callback;
    this.callback = undefined;
    return callback?.();
  }
  static from(...items) {
    return new Disposable(async () => {
      const results = await Promise.allSettled(items.map(async item => item.dispose()));
      const failed = results.find(result => result.status === 'rejected');
      if (failed) throw failed.reason;
    });
  }
}

class TextEdit {
  constructor(range, newText) {
    this.range = range;
    this.newText = newText;
  }
  static replace(range, newText) { return new TextEdit(range, newText); }
  static insert(position, newText) { return new TextEdit(new Range(position, position), newText); }
  static delete(range) { return new TextEdit(range, ''); }
}

class WorkspaceEdit {
  #resources = new Map();
  get size() { return this.#resources.size; }
  has(uri) { return this.#resources.has(uri.toString()); }
  get(uri) { return this.#resources.get(uri.toString())?.edits.slice() ?? []; }
  entries() { return [...this.#resources.values()].map(({ uri, edits }) => [uri, edits.slice()]); }
  set(uri, edits) {
    const key = uri.toString();
    if (edits.length) this.#resources.set(key, { uri, edits: Array.from(edits) });
    else this.#resources.delete(key);
  }
  #append(uri, edit) {
    const resource = this.#resources.get(uri.toString());
    if (resource) resource.edits.push(edit);
    else this.set(uri, [edit]);
  }
  replace(uri, range, newText) { this.#append(uri, TextEdit.replace(range, newText)); }
  insert(uri, position, newText) { this.#append(uri, TextEdit.insert(position, newText)); }
  delete(uri, range) { this.#append(uri, TextEdit.delete(range)); }
}

class RelativePattern {
  constructor(base, pattern) {
    this.baseUri = typeof base === 'string' ? Uri.file(base) : base.uri ?? base;
    this.pattern = pattern;
  }
  get base() { return this.baseUri.fsPath; }
}

function selectorScore(selector, document) {
  if (Array.isArray(selector)) return selector.reduce((score, entry) => Math.max(score, selectorScore(entry, document)), 0);
  if (typeof selector === 'string') selector = { language: selector };
  if (!selector || selector.notebookType) return 0;
  let score = 0;
  for (const [wanted, actual] of [[selector.language, document.languageId], [selector.scheme, document.uri.scheme]]) {
    if (wanted === undefined) continue;
    if (wanted !== '*' && wanted !== actual) return 0;
    score = Math.max(score, wanted === '*' ? 5 : 10);
  }
  if (selector.pattern !== undefined) {
    let filename = document.uri.scheme === 'file' ? document.uri.fsPath : document.uri.path;
    let pattern = selector.pattern;
    if (typeof pattern !== 'string') {
      if (document.uri.scheme !== 'file' || pattern?.baseUri?.scheme !== 'file') return 0;
      filename = path.relative(pattern.baseUri.fsPath, filename);
      if (filename === '..' || filename.startsWith('..' + path.sep) || path.isAbsolute(filename)) return 0;
      pattern = pattern.pattern;
    }
    if (!path.posix.matchesGlob(filename.split(path.sep).join('/'), pattern)) return 0;
    score = 10;
  }
  return score;
}

class Hover {
  constructor(contents, range) {
    this.contents = Array.isArray(contents) ? contents : [contents];
    this.range = range;
  }
}

class MarkdownString {
  constructor(value = '', supportThemeIcons = false) {
    this.value = value;
    this.supportThemeIcons = supportThemeIcons;
  }
  appendMarkdown(value) { this.value += value; return this; }
  appendText(value) {
    this.value += value.replace(/([\\`*_{}\[\]()<>#+\-.!|~])/g, '\\$1');
    return this;
  }
  appendCodeblock(value, language = '') {
    const runs = value.match(/`+/g) ?? [];
    const fence = '`'.repeat(runs.reduce((length, run) => Math.max(length, run.length + 1), 3));
    this.value += '\n' + fence + language + '\n' + value + '\n' + fence + '\n';
    return this;
  }
}

class CompletionItem {
  constructor(label, kind) { this.label = label; this.kind = kind; }
}

class CompletionList {
  constructor(items = [], isIncomplete = false) { this.items = items; this.isIncomplete = isIncomplete; }
}

const CompletionItemKind = Object.freeze(Object.fromEntries(
  'Text Method Function Constructor Field Variable Class Interface Module Property Unit Value Enum Keyword Snippet Color Reference File Folder EnumMember Constant Struct Event Operator TypeParameter User Issue'.split(' ')
    .map((name, index) => [name, index])
));
const CompletionTriggerKind = Object.freeze({ Invoke: 0, TriggerCharacter: 1, TriggerForIncompleteCompletions: 2 });

const extraTypes = require('./types.cjs').createTypes({ Uri, Position, Range, Selection, Disposable, MarkdownString });

function createLanguageFeatures(editor, register, openDocument, diagnostics) {
  const formatters = new Set();
  const hovers = new Set();
  const completions = new Set();
  const references = new Set();
  const symbols = new Set();
  const renames = new Set();
  const signatures = new Set();
  const rangeFormatters = new Set();
  const actions = new Set();
  const lenses = new Set();
  const links = new Set();
  const highlights = new Set();
  function add(providers, selector, provider, triggers = []) {
    const entry = { selector, provider, triggers, requests: new Set(), disposed: false };
    providers.add(entry);
    return new Disposable(() => {
      providers.delete(entry);
      entry.disposed = true;
      for (const source of entry.requests) source.cancel();
    });
  }
  async function invoke(entry, callback) {
    if (entry.disposed) return;
    const source = new extraTypes.CancellationTokenSource();
    entry.requests.add(source);
    const cancelled = new Promise(resolve => source.token.onCancellationRequested(() => resolve(undefined)));
    try {
      const value = await Promise.race([callback(entry.provider, source.token), cancelled]);
      if (!source.token.isCancellationRequested) return value;
    } finally {
      entry.requests.delete(source);
      source.dispose();
    }
  }
  function registerQuery(id, callback) {
    register(id, (uri, ...args) => callback(openDocument(uri), ...args));
  }
  function matching(providers, document) {
    return [...providers].reverse().map(entry => ({ entry, score: selectorScore(entry.selector, document) }))
      .filter(match => match.score > 0).sort((a, b) => b.score - a.score);
  }
  async function collect(providers, document, callback) {
    const results = await Promise.allSettled(matching(providers, document).map(({ entry }) => invoke(entry, callback)));
    return results.flatMap(result => result.status === 'fulfilled' && result.value != null ? result.value : []);
  }
  const options = { tabSize: 4, insertSpaces: true };
  registerQuery('vscode.executeFormatRangeProvider', async (document, range, settings = options) => {
    const [match] = matching(rangeFormatters, document);
    if (!match) return [];
    return await invoke(match.entry, (provider, token) =>
      provider.provideDocumentRangeFormattingEdits(document, document.validateRange(range), settings, token)) ?? [];
  });
  registerQuery('vscode.executeDocumentHighlights', (document, position) => collect(highlights, document, (provider, token) =>
    provider.provideDocumentHighlights(document, document.validatePosition(position), token)));
  async function resolvedItems(providers, document, provide, resolve, limit) {
    const items = [];
    for (const { entry } of matching(providers, document)) {
      const provided = await invoke(entry, provide);
      for (const item of provided ?? []) {
        const resolved = items.length < limit && entry.provider[resolve]
          ? await invoke(entry, (provider, token) => provider[resolve](item, token)) : undefined;
        if (!entry.disposed) items.push(resolved ?? item);
      }
    }
    return items;
  }
  registerQuery('vscode.executeCodeLensProvider', (document, limit = 0) => resolvedItems(lenses, document,
    (provider, token) => provider.provideCodeLenses(document, token), 'resolveCodeLens', limit));
  registerQuery('vscode.executeLinkProvider', (document, limit = 0) => resolvedItems(links, document,
    (provider, token) => provider.provideDocumentLinks(document, token), 'resolveDocumentLink', limit));
  registerQuery('vscode.executeCodeActionProvider', (document, range, kind, limit = 0) => {
    const only = typeof kind === 'string' ? new extraTypes.CodeActionKind(kind) : kind;
    const context = { only, triggerKind: extraTypes.CodeActionTriggerKind.Invoke,
      diagnostics: diagnostics.getDiagnostics(document.uri).filter(item => range.intersection(item.range)) };
    return resolvedItems(actions, document, async (provider, token) => {
      const items = await provider.provideCodeActions(document, range, context, token);
      return (items ?? []).filter(item => !only || (item.kind && only.contains(item.kind)));
    }, 'resolveCodeAction', limit);
  });
  async function format(document, formattingOptions = options, requireFormatter = false) {
    const [match] = matching(formatters, document);
    if (!match && requireFormatter) throw new Error('No formatter registered for ' + document.languageId + '.');
    if (!match) return [];
    return await invoke(match.entry, (provider, token) => provider.provideDocumentFormattingEdits(document, formattingOptions, token)) ?? [];
  }
  registerQuery('vscode.executeFormatDocumentProvider', (document, formattingOptions) => format(document, formattingOptions));
  register('editor.action.formatDocument', async () => {
    const { document } = editor;
    const version = document.version;
    const edits = await format(document, options, true);
    if (version !== document.version) throw new Error('Document changed during formatting.');
    const applied = await editor.edit(builder => {
      for (const edit of edits) builder.replace(edit.range, edit.newText);
    });
    if (!applied) throw new Error('Formatter produced overlapping edits.');
  });
  registerQuery('vscode.executeHoverProvider', (document, position) => collect(hovers, document, (provider, token) =>
    provider.provideHover(document, document.validatePosition(position), token)));
  const navigation = {};
  for (const feature of ['Definition', 'Declaration', 'Implementation', 'TypeDefinition']) {
    const providers = new Set();
    navigation['register' + feature + 'Provider'] = (selector, provider) => add(providers, selector, provider);
    registerQuery('vscode.execute' + feature + 'Provider', (document, position) =>
      collect(providers, document, (provider, token) => provider['provide' + feature](document, document.validatePosition(position), token)));
  }
  registerQuery('vscode.executeReferenceProvider', (document, position) => collect(references, document, (provider, token) =>
    provider.provideReferences(document, document.validatePosition(position), { includeDeclaration: true }, token)));
  registerQuery('vscode.executeDocumentSymbolProvider', document => collect(symbols, document, (provider, token) =>
    provider.provideDocumentSymbols(document, token)));
  registerQuery('vscode.executeDocumentRenameProvider', async (document, position, newName) => {
    if (typeof newName !== 'string') throw new TypeError('Rename requires a new name.');
    const at = document.validatePosition(position);
    for (const { entry } of matching(renames, document)) {
      const edits = await invoke(entry, async (provider, token) => {
        if (provider.prepareRename) {
          const prepared = await provider.prepareRename(document, at, token);
          if (prepared == null || token.isCancellationRequested) return;
        }
        return provider.provideRenameEdits(document, at, newName, token);
      });
      if (edits != null) return edits;
    }
  });
  registerQuery('vscode.executeSignatureHelpProvider', async (document, position, triggerCharacter) => {
    const at = document.validatePosition(position);
    const context = { triggerKind: extraTypes.SignatureHelpTriggerKind.Invoke, triggerCharacter, isRetrigger: false };
    for (const { entry } of matching(signatures, document)) {
      try {
        const help = await invoke(entry, (provider, token) => provider.provideSignatureHelp(document, at, token, context));
        if (help != null) return help;
      } catch {
        // Signature help continues to the next matching provider after a failure.
      }
    }
  });
  registerQuery('vscode.executeCompletionItemProvider', async (document, position, triggerCharacter, itemResolveCount = 0) => {
    const context = triggerCharacter === undefined ? { triggerKind: CompletionTriggerKind.Invoke }
      : { triggerKind: CompletionTriggerKind.TriggerCharacter, triggerCharacter };
    const entries = matching(completions, document).filter(({ entry }) => triggerCharacter === undefined || entry.triggers.includes(triggerCharacter));
    const list = new CompletionList();
    for (const score of new Set(entries.map(entry => entry.score))) {
      const group = entries.filter(entry => entry.score === score);
      const results = await Promise.allSettled(group.map(({ entry }) => invoke(entry, (provider, token) =>
        provider.provideCompletionItems(document, document.validatePosition(position), token, context))));
      for (const [index, result] of results.entries()) {
        if (result.status !== 'fulfilled' || result.value == null) continue;
        const items = Array.isArray(result.value) ? result.value : result.value.items;
        list.isIncomplete ||= Boolean(result.value.isIncomplete);
        const { entry } = group[index];
        if (entry.disposed) continue;
        for (let item of items) {
          if (list.items.length < itemResolveCount && entry.provider.resolveCompletionItem) {
            item = await invoke(entry, (provider, token) => provider.resolveCompletionItem(item, token)) ?? item;
          }
          if (entry.disposed) break;
          list.items.push(item);
        }
      }
      if (list.items.length) break;
    }
    return list;
  });
  return {
    match: selectorScore,
    ...diagnostics,
    registerDocumentRangeFormattingEditProvider: (selector, provider) => add(rangeFormatters, selector, provider),
    registerCodeActionsProvider: (selector, provider) => add(actions, selector, provider),
    registerCodeLensProvider: (selector, provider) => add(lenses, selector, provider),
    registerDocumentLinkProvider: (selector, provider) => add(links, selector, provider),
    registerDocumentHighlightProvider: (selector, provider) => add(highlights, selector, provider),
    registerDocumentFormattingEditProvider: (selector, provider) => add(formatters, selector, provider),
    registerHoverProvider: (selector, provider) => add(hovers, selector, provider),
    ...navigation,
    registerReferenceProvider: (selector, provider) => add(references, selector, provider),
    registerDocumentSymbolProvider: (selector, provider) => add(symbols, selector, provider),
    registerRenameProvider: (selector, provider) => add(renames, selector, provider),
    registerSignatureHelpProvider: (selector, provider) => add(signatures, selector, provider),
    registerCompletionItemProvider: (selector, provider, ...triggers) => add(completions, selector, provider, triggers)
  };
}

function createDiagnostics() {
  const collections = new Set();
  const changed = new extraTypes.EventEmitter();
  function createDiagnosticCollection(name = '') {
    const entries = new Map();
    collections.add(entries);
    const collection = {
      name,
      get: uri => entries.get(uri.toString())?.[1]?.slice(),
      has: uri => entries.has(uri.toString()),
      set(uriOrEntries, diagnostics) {
        if (!collections.has(entries)) throw new Error('Disposed diagnostic collection.');
        if (!uriOrEntries) return collection.clear();
        const updates = Array.isArray(uriOrEntries) ? uriOrEntries : [[uriOrEntries, diagnostics]];
        const changedUris = new Map();
        for (const [uri, items] of updates) {
          const key = uri.toString();
          if (!items) entries.delete(key);
          else {
            const previous = changedUris.has(key) ? entries.get(key)?.[1] ?? [] : [];
            entries.set(key, [uri, [...previous, ...items]]);
          }
          changedUris.set(key, uri);
        }
        if (changedUris.size) changed.fire({ uris: [...changedUris.values()] });
      },
      delete: uri => collection.set(uri, undefined),
      clear() {
        const uris = Array.from(entries.values(), ([uri]) => uri);
        entries.clear();
        if (uris.length) changed.fire({ uris });
      },
      forEach(callback, receiver) {
        for (const [uri, items] of entries.values()) callback.call(receiver, uri, items.slice(), collection);
      },
      dispose() { collections.delete(entries); collection.clear(); }
    };
    return collection;
  }
  function getDiagnostics(uri) {
    if (uri) return Array.from(collections).flatMap(entries => entries.get(uri.toString())?.[1] ?? []);
    const all = new Map();
    for (const entries of collections) for (const [key, [resource, items]] of entries) {
      if (!all.has(key)) all.set(key, [resource, []]);
      all.get(key)[1].push(...items);
    }
    return [...all.values()];
  }
  return { createDiagnosticCollection, getDiagnostics, onDidChangeDiagnostics: changed.event };
}

function createConfiguration(manifest) {
  const defaults = new Map([['editor.tabSize', 4], ['editor.insertSpaces', true]]);
  for (const section of [manifest?.contributes?.configuration ?? []].flat()) {
    for (const [key, property] of Object.entries(section.properties ?? {})) {
      if (Object.hasOwn(property, 'default')) defaults.set(key, property.default);
    }
  }
  const layers = [defaults, new Map(), new Map(), new Map()];
  const changed = new extraTypes.EventEmitter();
  function getConfiguration(section) {
    const qualify = key => [section, key].filter(Boolean).join('.');
    function inspect(key) {
      const name = qualify(key);
      if (!layers.some(layer => layer.has(name))) return;
      const [defaultValue, globalValue, workspaceValue, workspaceFolderValue] =
        layers.map(layer => structuredClone(layer.get(name)));
      return { key: name, defaultValue, globalValue, workspaceValue, workspaceFolderValue };
    }
    function get(key, fallback) {
      const name = qualify(key);
      const layer = layers.findLast(layer => layer.has(name));
      return layer ? structuredClone(layer.get(name)) : fallback;
    }
    return {
      get, has: key => layers.some(layer => layer.has(qualify(key))), inspect,
      async update(key, value, target = 2, overrideInLanguage = false) {
        const index = target === true ? 1 : target === false || target == null ? 2 : target;
        if (![1, 2, 3].includes(index) || overrideInLanguage) throw new Error('Unsupported configuration scope.');
        const name = qualify(key);
        if (value === undefined) layers[index].delete(name);
        else layers[index].set(name, structuredClone(value));
        changed.fire({ affectsConfiguration: section => section === name || name.startsWith(section + '.') || section.startsWith(name + '.') });
      }
    };
  }
  return { getConfiguration, onDidChangeConfiguration: changed.event };
}

function isWithin(root, filename) {
  const relative = path.relative(root, filename);
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function workspaceFileSystem(root) {
  const { FileType, FileSystemError } = extraTypes;
  function type(info) {
    if (info.isFile()) return FileType.File;
    if (info.isDirectory()) return FileType.Directory;
    return info.isSymbolicLink() ? FileType.SymbolicLink : FileType.Unknown;
  }
  async function read(uri, operation) {
    if (uri?.scheme !== 'file' || !isWithin(root, uri.fsPath)) throw FileSystemError.NoPermissions(uri);
    try {
      const canonicalRoot = await fs.realpath(root);
      const filename = await fs.realpath(uri.fsPath);
      if (!isWithin(canonicalRoot, filename)) throw FileSystemError.NoPermissions(uri);
      return await operation(filename);
    } catch (error) {
      const translate = { ENOENT: 'FileNotFound', EACCES: 'NoPermissions', EPERM: 'NoPermissions',
        ENOTDIR: 'FileNotADirectory', EISDIR: 'FileIsADirectory' }[error.code];
      if (translate) throw FileSystemError[translate](uri);
      throw error;
    }
  }
  const readOnly = async uri => { throw FileSystemError.NoPermissions(uri); };
  return {
    readFile: uri => read(uri, async filename => {
      if (!(await fs.stat(filename)).isFile()) throw FileSystemError.Unavailable(uri);
      return fs.readFile(filename);
    }),
    stat: uri => read(uri, async filename => {
      const info = await fs.stat(filename);
      return { type: type(info), size: info.size, mtime: info.mtimeMs, ctime: info.birthtimeMs };
    }),
    readDirectory: uri => read(uri, async filename =>
      (await fs.readdir(filename, { withFileTypes: true })).map(entry => [entry.name, type(entry)])),
    isWritableFileSystem: scheme => scheme === 'file' ? false : undefined,
    writeFile: readOnly, createDirectory: readOnly, rename: readOnly, copy: readOnly, delete: readOnly
  };
}

function workspaceFileSearch(root, fileSystem, configuration) {
  function matcher(glob) {
    const base = typeof glob === 'string' ? root : glob?.baseUri?.fsPath;
    const pattern = typeof glob === 'string' ? glob : glob?.pattern;
    if (!base || typeof pattern !== 'string') throw new TypeError('Expected a workspace glob pattern.');
    return filename => isWithin(base, filename) &&
      path.posix.matchesGlob(path.relative(base, filename).split(path.sep).join('/'), pattern);
  }
  return async function findFiles(include, exclude, maxResults = Infinity, token) {
    const matches = matcher(include);
    const configured = exclude === undefined ? configuration.getConfiguration('files').get('exclude', {}) : {};
    const ignored = exclude == null
      ? Object.entries(configured).filter(([, enabled]) => enabled === true).map(([pattern]) => matcher(pattern))
      : [matcher(exclude)];
    const found = [];
    const pending = [root];
    while (pending.length && found.length < maxResults && !token?.isCancellationRequested) {
      const directory = pending.pop();
      for (const [name, type] of await fileSystem.readDirectory(Uri.file(directory))) {
        if (token?.isCancellationRequested || found.length >= maxResults) break;
        const filename = path.join(directory, name);
        if (ignored.some(skip => skip(filename))) continue;
        if (type === extraTypes.FileType.Directory) pending.push(filename);
        if (type === extraTypes.FileType.File && matches(filename)) found.push(Uri.file(filename));
      }
    }
    return found;
  };
}

function createApi(input, root, manifest) {
  const documentChanged = new extraTypes.EventEmitter();
  const selectionChanged = new extraTypes.EventEmitter();
  function createBuffer(input) {
    if (typeof input?.text !== 'string' || typeof input.file !== 'string') throw new Error('Invalid editor document.');
    let text = input.text;
    let starts;
    let lines;
    let version = 1;
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    function indexLines() {
      starts = [0];
      for (const match of text.matchAll(/\r\n|\r|\n/g)) starts.push(match.index + match[0].length);
      lines = text.split(/\r\n|\r|\n/);
    }
    indexLines();

    function offsetAt(position) {
      if (position.line >= lines.length) return text.length;
      return starts[position.line] + Math.min(position.character, lines[position.line].length);
    }
    function positionAt(offset) {
      offset = Math.max(0, Math.min(offset, text.length));
      let low = 0;
      let high = starts.length;
      while (low + 1 < high) {
        const mid = Math.floor((low + high) / 2);
        if (starts[mid] <= offset) low = mid;
        else high = mid;
      }
      return new Position(low, Math.min(offset - starts[low], lines[low].length));
    }
    function lineAt(value) {
      const line = typeof value === 'number' ? value : positionAt(offsetAt(value)).line;
      if (!Number.isInteger(line) || line < 0 || line >= lines.length) throw new Error('Invalid line number.');
      const content = lines[line];
      const range = new Range(line, 0, line, content.length);
      const next = line + 1 < lines.length ? new Position(line + 1, 0) : range.end;
      return {
        lineNumber: line, text: content, range, rangeIncludingLineBreak: new Range(range.start, next),
        firstNonWhitespaceCharacterIndex: content.length - content.trimStart().length,
        isEmptyOrWhitespace: content.trim().length === 0
      };
    }
    const filename = path.resolve(root, input.file);
    const document = {
      uri: Uri.file(filename), fileName: filename, languageId: input.language || 'plaintext',
      eol: eol === '\n' ? 1 : 2, isClosed: false, isUntitled: false,
      get version() { return version; },
      get isDirty() { return Boolean(input.isDirty) || text !== input.text; },
      get lineCount() { return lines.length; },
      getWordRangeAtPosition(position, regex = /[\p{L}\p{N}_]+/u) {
        const at = document.validatePosition(position);
        const flags = regex.flags.replace(/[gy]/g, '') + 'g';
        for (const match of lines[at.line].matchAll(new RegExp(regex.source, flags))) {
          if (!match[0]) throw new Error('Word pattern must not match an empty string.');
          const end = match.index + match[0].length;
          if (match.index <= at.character && end >= at.character) return new Range(at.line, match.index, at.line, end);
        }
      },
      getText(range) { return range ? text.slice(offsetAt(range.start), offsetAt(range.end)) : text; },
      validatePosition: position => positionAt(offsetAt(position)),
      validateRange: range => new Range(positionAt(offsetAt(range.start)), positionAt(offsetAt(range.end))),
      offsetAt, positionAt, lineAt
    };
    function validPosition(position) {
      return Number.isInteger(position?.line) && position.line >= 0 && position.line < lines.length
        && Number.isInteger(position.character) && position.character >= 0 && position.character <= lines[position.line].length;
    }
    function prepare(changes, selection, validate) {
      const edits = [];
      for (const change of changes) {
        const range = change?.range;
        if (!range || typeof change.newText !== 'string' || change.newEol !== undefined) return undefined;
        if (validate && (!validPosition(range.start) || !validPosition(range.end) || offsetAt(range.start) > offsetAt(range.end))) return undefined;
        edits.push({ start: offsetAt(range.start), end: offsetAt(range.end), value: change.newText.replace(/\r\n|\r|\n/g, eol) });
      }
      if (!edits.length) return () => undefined;
      edits.sort((a, b) => a.start - b.start || a.end - b.end);
      const parts = [];
      let previous = 0;
      for (const edit of edits) {
        if (edit.start < previous) return undefined;
        parts.push(text.slice(previous, edit.start), edit.value);
        previous = edit.end;
      }
      parts.push(text.slice(previous));
      function move(position) {
        const original = offsetAt(position);
        let shift = 0;
        for (const edit of edits) {
          if (original < edit.start) break;
          if (original < edit.end) return edit.start + shift + edit.value.length;
          shift += edit.value.length - (edit.end - edit.start);
        }
        return original + shift;
      }
      const anchor = selection && move(selection.anchor);
      const active = selection && move(selection.active);
      const contentChanges = edits.map(edit => ({
        range: new Range(positionAt(edit.start), positionAt(edit.end)),
        rangeOffset: edit.start, rangeLength: edit.end - edit.start, text: edit.value
      })).reverse();
      return () => {
        text = parts.join('');
        indexLines();
        version++;
        let changedSelection;
        if (selection) {
          const moved = new Selection(positionAt(anchor), positionAt(active));
          if (!selection.anchor.isEqual(moved.anchor) || !selection.active.isEqual(moved.active)) {
            currentSelection = moved;
            changedSelection = moved;
          }
        }
        return () => {
          documentChanged.fire({ document, contentChanges, reason: undefined });
          if (changedSelection) selectionChanged.fire({ textEditor: editor, selections: [changedSelection] });
        };
      };
    }
    return { document, prepare };
  }
  const activeBuffer = createBuffer(input);
  const { document } = activeBuffer;
  const buffers = new Map([[document.uri.toString(), activeBuffer]]);
  const additional = [];
  for (const item of input.documents ?? []) {
    const buffer = createBuffer(item);
    const key = buffer.document.uri.toString();
    if (buffers.has(key)) throw new Error('Duplicate editor document.');
    buffers.set(key, buffer);
    additional.push({ item, buffer });
  }
  function openDocument(uri) {
    const buffer = buffers.get(uri?.toString());
    if (!buffer) throw new Error('Document is not open in Sinus.');
    return buffer.document;
  }
  const closed = new Map();
  let closedBytes = 0;
  async function openProjectDocument(uri) {
    if (buffers.has(uri?.toString()) || !input.review_closed_files) return openDocument(uri);
    if (uri?.scheme !== 'file' || uri.url.search || uri.url.hash || !isWithin(root, uri.fsPath)) {
      throw extraTypes.FileSystemError.NoPermissions(uri);
    }
    const filename = uri.fsPath;
    const canonical = await fs.realpath(filename);
    if (path.relative(filename, canonical) !== '' || !isWithin(await fs.realpath(root), canonical)) {
      throw extraTypes.FileSystemError.NoPermissions(uri);
    }
    const info = await fs.stat(filename, { bigint: true });
    if (!info.isFile() || info.size > 1048576) throw extraTypes.FileSystemError.Unavailable(uri);
    const flags = require('node:fs').constants;
    const file = await fs.open(filename, flags.O_RDONLY | (flags.O_NOFOLLOW || 0) | (flags.O_NONBLOCK || 0));
    let text;
    let identity;
    try {
      const current = await file.stat({ bigint: true });
      if (!current.isFile() || info.dev !== current.dev || info.ino !== current.ino || current.size > 1048576) {
        throw extraTypes.FileSystemError.Unavailable(uri);
      }
      if (path.relative(filename, await fs.realpath(filename)) !== '') throw extraTypes.FileSystemError.NoPermissions(uri);
      if (!current.ino) throw extraTypes.FileSystemError.Unavailable(uri);
      let device = current.dev;
      // libuv exposes the low Windows volume serial and a 64-bit file index.
      // Sinus supplies the full volume serial from the unlinked project root.
      // Native review compares all 128 file-ID bits and rejects unsupported IDs.
      if (process.platform === 'win32' && input.project_device) {
        device = BigInt(input.project_device);
        if (current.dev !== device && current.dev !== BigInt.asUintN(32, device)) {
          throw extraTypes.FileSystemError.Unavailable(uri);
        }
      }
      identity = device.toString() + '-0-' + current.ino.toString();
      const data = Buffer.alloc(Number(current.size) + 1);
      let offset = 0;
      while (offset < data.length) {
        const { bytesRead } = await file.read(data, offset, data.length - offset, offset);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      if (BigInt(offset) !== current.size || data.subarray(0, offset).includes(0)) throw extraTypes.FileSystemError.Unavailable(uri);
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data.subarray(0, offset));
    } finally {
      await file.close();
    }
    if (buffers.has(uri.toString())) return openDocument(uri);
    if (closed.size >= 64 || closedBytes + Buffer.byteLength(text) > 3145728) throw extraTypes.FileSystemError.Unavailable(uri);
    const buffer = createBuffer({ file: filename, text });
    closedBytes += Buffer.byteLength(text);
    buffers.set(uri.toString(), buffer);
    closed.set(filename, { buffer, text, identity });
    return buffer.document;
  }
  let message = '';
  let preview;
  function createWebviewPanel(viewType, title, showOptions, options = {}) {
    const browserPanel = input.request_browser_panel === true;
    if (!browserPanel && !input.request_preview) throw new Error('A panel requires separate approval for this run.');
    if (preview || typeof title !== 'string' || title.length > 100 || !title.trim() || Buffer.byteLength(title) > 100 ||
        /[\x00-\x1f\x7f]/.test(title) || Object.keys(options).some(key =>
          !['enableScripts', 'enableCommandUris'].includes(key) || options[key] !== false)) {
      throw new Error(browserPanel ? 'Only one browser panel with scripts and command URIs disabled is supported.'
        : 'Only one static text panel without active content is supported.');
    }
    const content = browserPanel ? { title, html: '' } : { title, text: '' };
    preview = content;
    const disposed = new extraTypes.EventEmitter();
    let html = '';
    return {
      viewType, title, onDidDispose: disposed.event, reveal() {},
      dispose() { if (preview === content) { preview = undefined; disposed.fire(); disposed.dispose(); } },
      webview: {
        get html() { return html; },
        set html(value) {
          if (preview !== content || typeof value !== 'string' || value.length > 8192 || Buffer.byteLength(value) > 8192) {
            throw new Error('Panel content is unavailable or exceeds 8 KiB.');
          }
          // The native review receives the source as data and validates it before rendering.
          if (browserPanel) {
            if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) throw new Error('Invalid browser panel text.');
            content.html = html = value;
            return;
          }
          // Render a small formatting vocabulary as inert text. No DOM, URL
          // resolution, external assets, markup attributes or script execution.
          const stripped = value.replace(/<\/?(html|body|p|h[1-6]|ul|ol|li|pre|code|strong|em|b|i)>|<br\s*\/?>/gi,
            (tag, name) => !name || /^<\/(p|h[1-6]|li|pre)>$/i.test(tag) ? '\n' : '');
          if (stripped.includes('<') || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(stripped)) {
            throw new Error('Static panels support only basic text formatting.');
          }
          html = value;
          content.text = stripped.replace(/&(lt|gt|amp|quot|apos);/g, (_, key) =>
            ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[key]).trim();
        }
      }
    };
  }
  let terminalRequested = false;
  function createTerminal(options) {
    if (!input.request_terminal) throw new Error('Terminal creation requires separate approval for this run.');
    if (options !== undefined && typeof options !== 'string' &&
        (!options || Object.keys(options).some(key => key !== 'name') || typeof options.name !== 'string')) {
      throw new Error('Only the default project shell is supported.');
    }
    if (arguments.length > 1 || terminalRequested) throw new Error('Only one default project terminal may be requested.');
    terminalRequested = true;
    let disposed = false;
    return {
      name: (typeof options === 'string' ? options : options?.name) || 'Project terminal',
      show() {},
      dispose() { if (!disposed) terminalRequested = false; disposed = true; },
      sendText() { throw new Error('Sending commands to the project terminal is unsupported.'); }
    };
  }
  const bytes = Buffer.from(input.text);
  function fromByteOffset(offset) {
    if (!Number.isInteger(offset) || offset < 0 || offset > bytes.length || (bytes[offset] & 0xc0) === 0x80) {
      throw new Error('Invalid UTF-8 editor offset.');
    }
    return document.positionAt(bytes.toString('utf8', 0, offset).length);
  }
  let currentSelection = new Selection(fromByteOffset(input.anchor ?? input.caret ?? 0), fromByteOffset(input.caret ?? 0));
  const editor = {
    document, options: { tabSize: 4, insertSpaces: true }, viewColumn: 1,
    get selection() { return currentSelection; },
    set selection(value) {
      if (!(value instanceof Selection)) throw new TypeError('Expected a selection.');
      currentSelection = value;
      selectionChanged.fire({ textEditor: editor, selections: [value] });
    },
    get selections() { return [this.selection]; },
    async edit(callback) {
      const edits = [];
      let open = true;
      function replace(range, value) {
        if (!open) throw new Error('Edit builder has expired.');
        if (typeof value !== 'string') throw new Error('Replacement must be a string.');
        if (range instanceof Position) range = new Range(range, range);
        edits.push(new TextEdit(range, value));
      }
      try {
        callback({ replace, delete: range => replace(range, ''), insert: (position, value) => replace(position, value) });
      } finally {
        open = false;
      }
      const commit = activeBuffer.prepare(edits, this.selection, false);
      if (!commit) return false;
      commit()?.();
      return true;
    }
  };
  const callbacks = new Map();
  function register(id, callback) {
    if (callbacks.has(id)) throw new Error('Duplicate command: ' + id);
    callbacks.set(id, callback);
    return new Disposable(() => callbacks.delete(id));
  }
  const commands = {
    registerCommand: (id, callback, receiver) => register(id, callback.bind(receiver)),
    registerTextEditorCommand(id, callback, receiver) {
      return register(id, async (...args) => {
        let completion;
        const applied = await editor.edit(builder => {
          completion = callback.call(receiver, editor, builder, ...args);
        });
        await completion;
        if (!applied) throw new Error('Command produced overlapping edits.');
      });
    },
    async executeCommand(id, ...args) {
      if (!callbacks.has(id)) throw new Error('Unavailable command: ' + id);
      return callbacks.get(id)(...args);
    },
    async getCommands(filterInternal = false) {
      return [...callbacks.keys()].filter(id => !filterInternal || !id.startsWith('_'));
    }
  };
  register('editor.action.selectAll', () => {
    editor.selection = new Selection(document.positionAt(0), document.positionAt(document.getText().length));
  });
  async function typeText(args) {
    if (typeof args?.text !== 'string') throw new TypeError('Typing requires text.');
    const start = document.offsetAt(editor.selection.start);
    await editor.edit(builder => builder.replace(editor.selection, args.text));
    const end = document.positionAt(start + args.text.replace(/\r\n|\r|\n/g, document.eol === 2 ? '\r\n' : '\n').length);
    if (!editor.selection.isEmpty || !editor.selection.active.isEqual(end)) editor.selection = new Selection(end, end);
  }
  register('type', typeText);
  register('default:type', typeText);
  const folder = { index: 0, name: path.basename(root), uri: Uri.file(root) };
  const showMessage = async value => { message = String(value); };
  const configuration = createConfiguration(manifest);
  const fileSystem = workspaceFileSystem(root);
  const api = {
    ...extraTypes,
    RelativePattern, Hover, MarkdownString, CompletionItem, CompletionList, CompletionItemKind, CompletionTriggerKind,
    languages: createLanguageFeatures(editor, register, openDocument, createDiagnostics()),
    Uri, Position, Range, Selection, Disposable, TextEdit, WorkspaceEdit, EndOfLine: { LF: 1, CRLF: 2 }, commands,
    workspace: {
      ...configuration,
      findFiles: workspaceFileSearch(root, fileSystem, configuration),
      fs: fileSystem, onDidChangeTextDocument: documentChanged.event,
      workspaceFolders: [folder], name: folder.name, rootPath: root, isTrusted: true,
      getWorkspaceFolder: uri => uri.scheme === 'file' && isWithin(root, uri.fsPath) ? folder : undefined,
      asRelativePath(resource, includeWorkspaceFolder = false) {
        const filename = typeof resource === 'string' ? resource : resource.fsPath;
        if (!isWithin(root, filename)) return filename;
        const relative = path.relative(root, filename).split(path.sep).join('/');
        return includeWorkspaceFolder ? [folder.name, relative].filter(Boolean).join('/') : relative;
      },
      get textDocuments() { return Array.from(buffers.values(), buffer => buffer.document); },
      async openTextDocument(resource) {
        const uri = typeof resource === 'string' ? Uri.file(path.resolve(root, resource)) : resource;
        return openProjectDocument(uri);
      },
      async applyEdit(workspaceEdit) {
        const commits = [];
        for (const [uri, edits] of workspaceEdit.entries()) {
          const buffer = buffers.get(uri.toString());
          if (!buffer) return false;
          const commit = buffer.prepare(edits, buffer === activeBuffer ? editor.selection : undefined, true);
          if (!commit) return false;
          commits.push(commit);
        }
        const notifications = commits.map(commit => commit());
        for (const notify of notifications) notify?.();
        return true;
      }
    },
    window: {
      createTerminal,
      createWebviewPanel,
      activeTextEditor: editor, visibleTextEditors: [editor],
      onDidChangeTextEditorSelection: selectionChanged.event,
      showInformationMessage: showMessage, showWarningMessage: showMessage, showErrorMessage: showMessage
    },
    env: { appName: 'Sinus', language: 'en', uiKind: 1, isTelemetryEnabled: false }
  };
  function result() {
    const response = { ok: true, text: document.getText(), message };
    if (terminalRequested) response.open_terminal = true;
    if (preview?.text) response.preview = { ...preview };
    if (preview?.html) response.browser_panel = { ...preview };
    if (input.documents) {
      response.edits = additional.filter(({ item, buffer }) => item.text !== buffer.document.getText())
        .map(({ item, buffer }) => ({ file: item.file, text: buffer.document.getText() }));
    }
    const closedEdits = [];
    for (const [file, { buffer, text: original, identity }] of closed) {
      const text = buffer.document.getText();
      if (text !== original) closedEdits.push({ file, original, text, identity });
    }
    if (closedEdits.length) response.closed_edits = closedEdits;
    return response;
  }
  return { api, result };
}

module.exports = { createApi, Uri };
