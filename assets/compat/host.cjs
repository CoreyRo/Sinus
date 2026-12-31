'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash, randomUUID } = require('node:crypto');
const Module = require('node:module');
const { createApi, Uri } = require('./api.cjs');

function localPath(root, candidate) {
  const relative = path.relative(root, candidate);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error('Extension entry must be inside its extension directory.');
  }
  return candidate;
}

function failure(error) {
  try {
    return { ok: false, error: String(error?.message || error) };
  } catch {
    return { ok: false, error: 'Extension failed with an unreadable error.' };
  }
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function readIfPresent(read, fallback) {
  try {
    return read();
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

function isModuleEntry(entry, root, manifest) {
  const suffix = path.extname(entry).toLowerCase();
  if (suffix !== '.js') return suffix === '.mjs';
  for (let dir = path.dirname(entry); dir !== root; dir = path.dirname(dir)) {
    const file = path.join(dir, 'package.json');
    const content = readIfPresent(() => fs.readFileSync(localPath(root, fs.realpathSync(file)), 'utf8'), undefined);
    if (content !== undefined) return JSON.parse(content.replace(/^\uFEFF/, '')).type === 'module';
  }
  return manifest.type === 'module';
}

function memento(directory) {
  // One atomically replaced record per key lets independent hosts update
  // different keys without losing changes from another process.
  const recordPath = key => path.join(directory, digest(key) + '.json');
  const readRecord = file => readIfPresent(() => JSON.parse(fs.readFileSync(file, 'utf8')), undefined);
  return {
    keys() {
      const names = readIfPresent(() => fs.readdirSync(directory), []);
      return names.filter(name => name.endsWith('.json'))
        .map(name => readRecord(path.join(directory, name))?.key).filter(key => key !== undefined);
    },
    get(key, fallback) {
      const record = readRecord(recordPath(key));
      return record === undefined ? fallback : record.value;
    },
    async update(key, value) {
      const file = recordPath(key);
      if (value === undefined) {
        readIfPresent(() => fs.unlinkSync(file), undefined);
        return;
      }
      const encoded = JSON.stringify(value);
      if (encoded === undefined) throw new TypeError('Extension state must be JSON serializable.');
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      const temp = path.join(directory, randomUUID() + '.tmp');
      try {
        fs.writeFileSync(temp, '{"key":' + JSON.stringify(key) + ',"value":' + encoded + '}', { flag: 'wx', mode: 0o600 });
        fs.renameSync(temp, file);
      } finally {
        readIfPresent(() => fs.unlinkSync(temp), undefined);
      }
    }
  };
}

function extensionContext(api, root, manifest, workspace, activate) {
  const id = [manifest.publisher, manifest.name || path.basename(root)].filter(Boolean).join('.');
  const profile = process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA || os.homedir(), 'Pulse')
    : path.join(path.isAbsolute(process.env.XDG_DATA_HOME || '') ? process.env.XDG_DATA_HOME : path.join(os.homedir(), '.local/share'), 'pulse');
  const store = path.join(profile, 'extension-host', digest(manifest.publisher && manifest.name ? id.toLowerCase() : root));
  const workspacePath = fs.realpathSync(workspace);
  const project = digest(process.platform === 'win32' ? workspacePath.toLowerCase() : workspacePath);
  const projectStore = path.join(store, 'workspaces', project);
  function storagePath(parent, name) {
    fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
    return path.join(parent, name);
  }
  let activation;
  let active = false;
  let exported;
  const extension = {
    id, packageJSON: manifest, extensionPath: root, extensionUri: Uri.file(root), extensionKind: api.ExtensionKind.UI,
    get isActive() { return active; },
    get exports() { return exported; },
    activate() {
      activation ??= Promise.resolve().then(() => activate(context)).then(value => {
        exported = value;
        active = true;
        return value;
      });
      return activation;
    }
  };
  const context = {
    extension, extensionPath: root, extensionUri: extension.extensionUri, extensionMode: api.ExtensionMode.Production,
    subscriptions: [], asAbsolutePath: relative => path.resolve(root, relative),
    workspaceState: memento(path.join(projectStore, 'state')),
    globalState: memento(path.join(store, 'state')),
    get storagePath() { return storagePath(projectStore, 'files'); },
    get globalStoragePath() { return storagePath(store, 'files'); },
    get logPath() { return storagePath(store, 'logs'); },
    get storageUri() { return Uri.file(this.storagePath); },
    get globalStorageUri() { return Uri.file(this.globalStoragePath); },
    get logUri() { return Uri.file(this.logPath); }
  };
  return context;
}

function registerVscodeImport(api) {
  if (typeof Module.register !== 'function') {
    throw new Error('ES module extensions require Node.js 18.19 or 20.6 and later.');
  }
  // Loader hooks run on another thread. Evaluate the bridge in the extension's
  // realm so imports and require('vscode') share the same document and commands.
  globalThis[Symbol.for('pulse.vscode')] = api;
  const bridge = `
    const api = globalThis[Symbol.for('pulse.vscode')];
    export default api;
    export const { ${Object.keys(api).join(', ')} } = api;
  `;
  const loader = `
    let url;
    export function initialize(bridgeUrl) { url = bridgeUrl; }
    export function resolve(specifier, context, nextResolve) {
      if (specifier === 'vscode') return { url, shortCircuit: true };
      return nextResolve(specifier, context);
    }
  `;
  Module.register('data:text/javascript,' + encodeURIComponent(loader), {
    data: 'data:text/javascript,' + encodeURIComponent(bridge)
  });
}

function readManifest(root) {
  const manifestPath = localPath(root, fs.realpathSync(path.join(root, 'package.json')));
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''));
}

function descriptor(root, manifest) {
  if (typeof manifest.browser === 'string' && !manifest.main) {
    throw new Error('Browser-only JavaScript requires an isolated browser runtime and cannot run in the Node command host.');
  }
  if (typeof manifest.main !== 'string' || !manifest.main.trim() || path.isAbsolute(manifest.main)) {
    throw new Error('Extension requires a local JavaScript main entry.');
  }
  const candidate = localPath(root, path.resolve(root, manifest.main));
  const entry = localPath(root, fs.realpathSync(require.resolve(candidate)));
  const suffix = path.extname(entry).toLowerCase();
  if (!['.js', '.cjs', '.mjs'].includes(suffix)) {
    throw new Error('Extension requires a JavaScript main entry.');
  }
  return { root, manifest, entry, esm: isModuleEntry(entry, root, manifest) };
}

// A reviewed folder can ship an extension dependency as an explicitly bundled
// npm package. Never look for peers in parent node_modules or user installations.
function bundledPeers(root, manifest) {
  const bundled = manifest.bundleDependencies ?? manifest.bundledDependencies;
  if (!Array.isArray(bundled) || !Array.isArray(manifest.extensionDependencies)) return [];
  const ids = new Set(manifest.extensionDependencies.filter(id => typeof id === 'string').map(id => id.toLowerCase()));
  const peers = [];
  for (const name of new Set(bundled)) {
    if (!ids.size) break;
    if (typeof name !== 'string' || !/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name)) continue;
    const directory = path.join(root, 'node_modules', name);
    const real = readIfPresent(() => fs.realpathSync(directory), undefined);
    if (!real) continue;
    if (path.relative(directory, real) !== '') throw new Error('Bundled extension packages must use unlinked directories.');
    const pkg = readIfPresent(() => readManifest(real), undefined);
    if (!pkg || typeof pkg.publisher !== 'string' || typeof pkg.name !== 'string') continue;
    if (ids.delete((pkg.publisher + '.' + pkg.name).toLowerCase())) peers.push(descriptor(real, pkg));
  }
  return peers;
}

async function loadExtension(item) {
  let extension;
  if (item.esm) {
    extension = await import(require('node:url').pathToFileURL(item.entry).href);
    if (typeof extension.activate !== 'function') extension = extension.default;
  } else {
    extension = require(item.entry);
  }
  if (typeof extension?.activate !== 'function') throw new Error('Extension must export activate().');
  return extension;
}

// The desktop review sends command two separately for compatibility. Validate
// the entire sequence before loading either package or invoking any command.
function reviewedCommands(manifest, first, { followup = '', followups = [] }) {
  if (typeof followup !== 'string' || !Array.isArray(followups) || followups.length > 6 ||
      (followups.length && !followup)) {
    throw new Error('Expected at most eight reviewed commands in order.');
  }
  const ids = followup ? [first, followup, ...followups] : [first];
  if (!followups.length) return ids;
  const valid = value => typeof value === 'string' && value.trim() === value && value.length > 0 &&
    Buffer.byteLength(value) <= 80 && !/[\x00-\x1f\x7f]/.test(value);
  const array = value => Array.isArray(value) ? value.slice(0, 64) : [];
  const commands = manifest.contributes?.commands;
  const declared = new Set();
  for (const item of array(commands)) {
    const title = item?.title;
    if (valid(item?.command) && (valid(title) || valid(title?.value) || valid(title?.original))) {
      declared.add(item.command);
    }
  }
  // Sinus also reviews an inferred formatter command for language extensions.
  const formatter = array(manifest.categories).includes('Formatters') ||
    array(manifest.activationEvents).some(event => event === 'onLanguage' ||
      (typeof event === 'string' && event.startsWith('onLanguage:') && valid(event.slice(11))));
  if (declared.size < 64 && formatter) {
    declared.add('editor.action.formatDocument');
  }
  if (ids.some(id => !valid(id) || !declared.has(id))) {
    throw new Error('Every command in the reviewed sequence must belong to the main extension.');
  }
  return ids;
}

async function run() {
  const [directory, command] = process.argv.slice(2);
  if (!directory || !path.isAbsolute(directory) || !command) {
    throw new Error('Expected an absolute extension directory and a command ID.');
  }
  const root = fs.realpathSync(directory);
  const manifest = readManifest(root);
  const primary = descriptor(root, manifest);
  const peers = bundledPeers(root, manifest);
  const input = JSON.parse(fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
  const commands = reviewedCommands(manifest, command, input);
  if (input.peer_folder) {
    const folder = input.peer_folder;
    if (typeof folder !== 'string' || !path.isAbsolute(folder) || path.relative(folder, fs.realpathSync(folder)) !== '') {
      throw new Error('An approved peer must have an absolute, unlinked package folder.');
    }
    const pkg = readManifest(folder);
    const id = typeof pkg.publisher === 'string' && typeof pkg.name === 'string' ? (pkg.publisher + '.' + pkg.name).toLowerCase() : '';
    if (!id || !Array.isArray(manifest.extensionDependencies) ||
        !manifest.extensionDependencies.some(value => typeof value === 'string' && value.toLowerCase() === id)) {
      throw new Error('The approved peer is not a declared extension dependency.');
    }
    peers.push(descriptor(folder, pkg));
  }
  const { api, result } = createApi(input, process.cwd(), manifest);
  const reviewedEditor = api.window.activeTextEditor;
  const reviewedDocument = reviewedEditor.document;
  const reviewedVersion = reviewedDocument.version;
  const reviewedCaret = reviewedEditor.selection.active;
  api.ExtensionMode = { Production: 1, Development: 2, Test: 3 };
  api.ExtensionKind = { UI: 1, Workspace: 2 };
  const activated = [];
  const registry = new Map();
  const contexts = [primary, ...peers].map(item => {
    const context = extensionContext(api, item.root, item.manifest, process.cwd(), async ctx => {
      const extension = await loadExtension(item);
      activated.push({ extension, context: ctx });
      return extension.activate(ctx);
    });
    const id = context.extension.id.toLowerCase();
    if (registry.has(id)) throw new Error('Duplicate extension ID: ' + id);
    registry.set(id, context.extension);
    return context;
  });
  api.extensions = {
    all: Object.freeze([...registry.values()]),
    getExtension: id => registry.get(id.toLowerCase()),
    onDidChange: new api.EventEmitter().event
  };
  const originalLoad = Module._load;
  Module._load = function (request, ...args) {
    return request === 'vscode' ? api : originalLoad.call(this, request, ...args);
  };
  try {
    if (primary.esm || peers.some(item => item.esm) || typeof Module.register === 'function') registerVscodeImport(api);
    let response;
    try {
      for (const peer of contexts.slice(1)) await peer.extension.activate();
      await contexts[0].extension.activate();
      for (const id of commands) await api.commands.executeCommand(id);
      response = result();
      if (input.request_outline) {
        const document = api.window.activeTextEditor.document;
        const version = document.version;
        const symbols = await api.commands.executeCommand('vscode.executeDocumentSymbolProvider', document.uri);
        if (version !== document.version) throw new Error('Document changed during outline collection.');
        response = result();
        response.outline = [];
        const pending = Array.isArray(symbols) ? symbols.slice(0, 100).reverse() : [];
        for (let visited = 0; pending.length && visited < 100; visited++) {
          const symbol = pending.pop();
          const line = (symbol?.selectionRange || symbol?.location?.range || symbol?.range)?.start?.line;
          if (symbol?.location?.uri && symbol.location.uri.toString() !== document.uri.toString()) continue;
          if (!Number.isSafeInteger(line) || line < 0 || line >= document.lineCount ||
              typeof symbol?.name !== 'string' || !symbol.name.trim() || Buffer.byteLength(symbol.name) > 120 ||
              /[\x00-\x1f\x7f]/.test(symbol.name)) continue;
          response.outline.push({ line, name: symbol.name });
          if (Array.isArray(symbol.children)) pending.push(...symbol.children.slice(0, 100 - visited - 1).reverse());
        }
      }
      if ((input.request_diagnostics === true || input.request_hover === true) &&
          reviewedDocument === api.window.activeTextEditor.document && reviewedDocument.version === reviewedVersion) {
        const plain = (text, limit) => typeof text === 'string' && Buffer.byteLength(text) <= limit &&
          text.trim() && !/[\x00-\x1f\x7f-\x9f]/.test(text);
        const report = { diagnostics: [], hover: '' };
        if (input.request_hover === true) {
          const hovers = await api.commands.executeCommand('vscode.executeHoverProvider', reviewedDocument.uri, reviewedCaret);
          for (const hover of hovers.slice(0, 8)) {
            if (!Array.isArray(hover?.contents)) continue;
            for (const item of hover.contents.slice(0, 8)) {
              const value = typeof item === 'string' ? item : item?.value;
              if (typeof value !== 'string' || Buffer.byteLength(value) > 2048) continue;
              const text = value.replace(/[\r\n\t]+/g, ' ').trim();
              if (plain(text, 2048)) { report.hover = text; break; }
            }
            if (report.hover) break;
          }
        }
        if (input.request_diagnostics === true) {
          for (const d of api.languages.getDiagnostics(reviewedDocument.uri).slice(0, 64)) {
            const line = d?.range?.start?.line;
            if (Number.isSafeInteger(line) && line >= 0 && line < reviewedDocument.lineCount &&
                Number.isInteger(d.severity) && d.severity >= 0 && d.severity < 4 && plain(d.message, 512)) {
              report.diagnostics.push({ line, severity: d.severity, message: d.message });
            }
          }
        }
        if (reviewedDocument !== api.window.activeTextEditor.document || reviewedDocument.version !== reviewedVersion) {
          throw new Error('Document changed while collecting reviewed provider results.');
        }
        response.providers = report;
      }
    } catch (error) {
      response = failure(error);
    }
    for (const { extension, context } of activated.reverse()) {
      try {
        await extension.deactivate?.();
      } catch (error) {
        if (response.ok) response = failure(error);
      }
      for (const item of context.subscriptions.slice().reverse()) {
        try {
          await item.dispose();
        } catch (error) {
          if (response.ok) response = failure(error);
        }
      }
    }
    return response;
  } finally {
    Module._load = originalLoad;
  }
}

// Drain the complete result before exiting. Extension timers must not keep this one-shot host alive.
function finish(response) {
  process.stdout.write('\nPULSE_RESULT:' + JSON.stringify(response) + '\n', () => process.exit(0));
}
run().then(finish, error => finish(failure(error)));
