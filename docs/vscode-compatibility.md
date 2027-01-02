# Run a VS Code command in Serum IDE

Sinus runs reviewed commands from local CommonJS and ES module extensions that use a subset of the VS Code API. Start with a command that reads or edits the active document.

**Run only code you trust.** Preview reads the manifest and contribution files without executing JavaScript. Approving an **Extension command** from a `main` entry starts Node.js with your full user permissions in the project folder. Sinus shares the text of every open project tab, including unsaved changes. Save and close any tab you want to exclude from that snapshot. The extension can also use Node.js to write files, start processes or access the network. Discarding an editor change leaves those outside effects in place.

## Try Uppercase Selection or Line

1. Install Node.js so Sinus can find `node` on Linux or `node.exe` on Windows via PATH. For ES modules, use Node.js 18.19 on the 18.x line or 20.6 and later. For providers that use file patterns, choose Node.js 22.5 or later with [`path.matchesGlob`](https://nodejs.org/download/release/v24.22.1/docs/api/path.html#pathmatchesglobpath-pattern). Keep [host.cjs](../assets/compat/host.cjs), [api.cjs](../assets/compat/api.cjs) and [types.cjs](../assets/compat/types.cjs) together in `assets/compat/` relative to the executable. On Windows look beside `Sinus.exe`. The Linux installer places the executable at `~/.local/opt/sinus/sinus` and the host files in `~/.local/opt/sinus/assets/compat/`.
2. Open a local project in **Serum IDE** and open a text file inside it. Type `try straße here` and select `straße`. You can leave the edit unsaved.
3. Select **Serum IDE > Extensions > Import VS Code extension**. Enter the full local path to [examples/vscode-command](../examples/vscode-command), the folder containing [package.json](../examples/vscode-command/package.json). For a standard Linux installation, enter the expanded absolute path, such as `/home/alex/.local/opt/sinus/examples/vscode-command`. Select **Preview**.
4. Under **Extension commands**, select **Review…** beside **Uppercase Selection or Line**. Check the active path, review all open project tabs and read the [extension code](../examples/vscode-command/extension.cjs). Select **Trust and run once**.
5. The buffer should read `try STRASSE here`. Review the edit before saving. To uppercase the whole line, place the caret on it with no selection and confirm another run.

Commands run directly from the unpacked folder. Keep that folder and its runtime dependencies available. **Install converted themes and snippets** is a separate, optional step for extensions that contribute those resources.

## Tested extensions

The following checks ran on Windows with Node.js 24.22.3. Each test launches the shipped command host in a temporary project with an unsaved buffer and verifies that the file on disk still contains its original text. The matrix covers the bundled examples. Third-party releases and interactive Serum behavior need separate verification. [Host integration tests](../tests/compat.test.cjs)

| Extension | Command | Verified result |
| --- | --- | --- |
| [Uppercase](../examples/vscode-command) | Uppercase Selection or Line | A reversed selection containing `straße` becomes `STRASSE`. With an empty selection the command changes just the current line and preserves CRLF. |
| [Sort Lines](../examples/vscode-sort-lines) | Sort Lines | A selection ending at column zero sorts the preceding lines, keeps the next line in place and preserves CRLF. |
| [Formatter](../examples/vscode-formatter) | Format Document | JavaScript formatting removes trailing spaces and tabs across lines. A plaintext invocation reports that no formatter registered for that language. |

## Installed package compatibility

The Windows checks inspected installed manifests without activating third-party JavaScript. An isolated Blood 0.0.28 test also passed the installed C# contribution through Serum’s snippet importer. Synthetic fixtures exercise editor behavior.

| Installed package | What the package declares | What Serum supports |
| --- | --- | --- |
| Microsoft C# 11.10.7 | All 42 snippet entries passed the importer individually. Importing the complete contribution returned the first 32, the per-contribution limit. | Numbered stops, mirrors, matching repeated filename defaults, choices and editor variables work in the [snippet fixtures](../src/extensions/vscode_snippets_tests.blood). Nested numbered placeholders and arbitrary regex transforms are skipped. The supported whole-value transforms are ASCII upcase, downcase and capitalize. |
| CSharpier 11.0.1 | One command and a Node extension entry point. | Serum can discover the command. The CSharpier formatter process was not run. |
| Prettier 12.4.0 | Two commands and separate Node and browser entries. | Serum reads the Node command declarations. The [formatter fixture](../examples/vscode-formatter) exercises formatting through a Node provider. The Prettier package itself was not activated. |

## Try Sort Lines

Type `pear`, `apple` and `plum` on separate lines in a scratch file. Place the caret anywhere in the file with no selection. Preview [examples/vscode-sort-lines](../examples/vscode-sort-lines), review [the command](../examples/vscode-sort-lines/extension.cjs) and run **Sort Lines**. The buffer should show `apple`, `pear` and `plum` in that order. To sort part of a file, select the lines first. The command includes each line the selection touches, except a final line where the selection ends at column zero.

The example queues a replacement for the active document in a `vscode.WorkspaceEdit` and calls `await vscode.workspace.applyEdit(edit)`. Review the result in Serum before saving.

## Try Format Document

1. Open a JavaScript file in Serum. Add spaces after the last word on two lines and leave the edits unsaved.
2. Preview [examples/vscode-formatter](../examples/vscode-formatter). The [manifest](../examples/vscode-formatter/package.json) declares a formatter category and a language activation event. Sinus offers **Format Document** even though the extension declares no commands.
3. Select **Review…** beside **Format Document**, check the file and [formatter code](../examples/vscode-formatter/extension.cjs), then choose **Trust and run once**. The formatter trims trailing whitespace across the buffer. Review the result before saving.

Sinus can only discover a potential formatter from its manifest. If you try this example on a Python file, the host reports that no formatter registered for Python.

## Edit several open tabs

Keep the files you need open in Serum. **Trust and run once** authorizes one command to receive all open project tabs. Their combined text must fit within 3 MiB. The host exposes one active editor and supplies the other buffers through `workspace.textDocuments`. Use the URI of each open document to queue its edits. For example, inside a command with `vscode` in scope, this code inserts a comment at the start of each open JavaScript document.

```js
const edit = new vscode.WorkspaceEdit();
for (const doc of vscode.workspace.textDocuments) {
  if (doc.languageId === 'javascript') {
    edit.insert(doc.uri, new vscode.Position(0, 0), '// Reviewed\n');
  }
}
if (!await vscode.workspace.applyEdit(edit)) {
  throw new Error('Could not apply the workspace edit.');
}
```

A command may also open an existing project text file with `workspace.openTextDocument` and propose a change to that snapshot. If the command returns changes to another file, Serum opens **Review extension workspace edit**. Use **Previous file** and **Next file** to inspect the changes, then choose **Apply workspace edit** or **Cancel**. Apply checks the reviewed text and whether each file is still open or closed. It then updates the buffers together and opens edited closed files as drafts. A stale or unsafe target cancels the entire operation. Closed targets also retain their filesystem identity through review, grouped undo, draft recovery and save. Save checks that identity before the normal atomic replacement. A concurrent replacement between the final check and the write can still race the save. Save each tab individually. To reverse the batch, keep the affected tabs open and choose **Edit → Rename symbol → Undo last workspace edit**. A direct Node.js filesystem write takes effect independently of this process.

## Run up to eight commands in one activation

Choose **Review…** for the first command. Select **Add next** once for each additional step, including repeats. Check the numbered command IDs in order. **Remove last** backs out the latest choice. Choose **Trust and run once** for one command or confirm the displayed command count for a sequence. **Cancel** clears the review.

Each approved sequence shares one activation in the current project, including registrations, in-memory state and drafts. The whole sequence has 30 seconds. A failure skips the remaining steps and discards the returned editor changes. Files or processes that extension code changed directly can still be affected.

To add an extension's document symbols to the native outline, choose **Include provider outline** before confirming. The host queries the active document's providers at the end of this run. Serum shows up to 100 symbol names with line navigation alongside its built-in outline. Changing the buffer text hides the imported symbols. When a command also proposes changes to other files, Serum gives the workspace edit review priority and omits the provider outline.

## What runs

**Allow static text panel** lets a command call `window.createWebviewPanel` to display a title and up to 8 KiB of formatted text in Serum’s command output. Headings, paragraphs, lists, inline emphasis, code and basic HTML entities are supported. Markup with attributes, scripts, links, external resources or unsupported tags is rejected. Serum displays this text directly.

**Allow an interactive panel proposal** lets a trusted command return a title and up to 8 KiB of HTML through the same API. The command still runs with your normal user permissions. After the command exits, reopen **Import** to inspect the title and markup. Choose **Open this panel once** to render it in the bundled Cyclops-derived helper, or **Dismiss panel** to discard it.

The helper renders headings, paragraphs, lists, emphasis, and code locally. In this example the button shows or hides the paragraph identified by `aria-controls`. A button without a target toggles its own state. Each panel supports up to 128 output nodes and 32 button actions. Scripts, inline CSS, external resources and editor commands are unavailable.

```html
<button id="toggle" aria-controls="details">More</button>
<p id="details" hidden>Details</p>
```

## Browser-only commands

In **Import**, preview a local folder whose `package.json` declares a `browser` file and omits `main`. Under **Browser commands**, choose **Review** beside a declared command ID. Check the path and complete script. **Dismiss browser command** cancels. **Run this browser command once** approves that exact command and script for one panel session. Each run needs new approval. Opening a panel proposed by a Node command grants no browser command access.

For example, save this manifest and `worker.js` together in a local folder.

```json
{"name":"signal","version":"1.0.0","browser":"./worker.js","contributes":{"commands":[{"command":"signal.show","title":"Show signal"}]}}
```

```js
const vscode = require('vscode');
exports.activate = function(context) {
  context.subscriptions.push(vscode.commands.registerCommand('signal.show', () => {
    vscode.window.showInformationMessage('Hello');
  }));
};
```

The bundled helper parses the entire module with a restricted interpreter. It accepts a virtual `vscode` import in CommonJS or ES module syntax, one `activate` function, one registration matching the chosen ID and a zero-argument callback. Use immutable string and integer constants with simple addition or concatenation. The callback can show one information message or set the HTML of one script-free panel using the local controls above. Each button event recomputes the same restricted output with the approved source and recorded button IDs.

The manifest can list up to 64 distinct command IDs. Each ID uses 1–128 ASCII letters, digits, dots, underscores or hyphens. The single UTF-8 script must fit in 8 KiB and have a relative `.js`, `.cjs` or `.mjs` path. Preview rejects links and traversal. Sinus rechecks the reviewed manifest, entry bytes and directory identity before sending the snapshot and before showing output. After a change, preview again.

The helper runs as an ordinary child process under your account. The restricted language exposes no filesystem, network, process, credential or editor APIs. The helper receives the relative entry name, reviewed script, command ID and local button events. Unsupported code stops there. Sinus never sends that script to the Node host. Packages declaring `main` use the separate Node review process.

**Allow one empty terminal** permits a successful run to request the user's default project shell using `window.createTerminal()`. The native terminal opens after the extension exits. The bridge accepts a display name and rejects custom executables, arguments, environment variables, working directories and `sendText`. Disposing the terminal before the command finishes cancels the request.

Use an absolute path to a local folder without linked paths. On Linux, preserve the exact case of the folder and entry filename. Set `main` in `package.json` to a relative JavaScript entry inside that folder. Preview checks the manifest and entry path. A listed command can still depend on an unsupported API.

| Entry | How the host loads it |
| --- | --- |
| `.cjs`, or `.js` with the default CommonJS package type | Use `require('vscode')` and export `activate` on `module.exports`. |
| `.mjs`, or `.js` with `"type": "module"` | Use `import * as vscode from 'vscode'` or named imports. Export `activate` directly or provide a default object with an `activate` method. |

Sinus lists up to 64 actions. It reads unique command IDs with plain text titles from the first 64 entries in `contributes.commands`. If space remains, it offers **Format Document** (`editor.action.formatDocument`) when the first 64 categories include `Formatters` or the first 64 activation events include `onLanguage` or `onLanguage:<id>`. An explicit command with that ID appears only once. These hints support discovery. Preview and opening a matching file never activate the extension.

For ES modules, the host uses `register()` from `node:module` to resolve imports of `vscode`. CommonJS and ES module code share the same API object during the run. Sinus calls the extension's exported `activate(context)`, then invokes the selected command by ID. Once per run, the host awaits `deactivate()` if provided, then calls `dispose()` on each subscription in reverse order. This cleanup also runs if activation or the command throws. Only the current invocation's registrations are available. Sinus limits each run to 30 seconds and captures up to 4 MiB of standard output, including logs and returned text.

The [integration tests](../tests/compat.test.cjs) exercise command registration and dispatch, the active editor, selection and current-line ranges, `getText`, `edit` with `replace`, and `showInformationMessage`. They check reversed UTF-8 selections, CRLF preservation, unknown commands and the example's on-disk file contents.

The bridge also exposes these partial mappings:

| Area | Available behavior |
| --- | --- |
| Commands | Register and execute commands in this process with `registerCommand`, `registerTextEditorCommand`, `getCommands` and `executeCommand`. Passing `true` to `getCommands` hides IDs beginning with an underscore. Built-ins include `editor.action.selectAll`, `type` and `default:type`. Both typing commands take an object with a `text` string. |
| Editor | One visible editor and one selection. Queue `insert`, `delete` or `replace` synchronously inside the edit callback. Overlapping edits fail. Assigning or moving the selection can fire `window.onDidChangeTextEditorSelection` during the command. The last information, warning or error message becomes status text. Action buttons and modal interactions are unavailable. |
| Document | File URI, name, language, version, line count, EOL, line and text lookup, word lookup with `getWordRangeAtPosition`, position and offset conversion, and range validation. JavaScript positions use zero-based lines and UTF-16 character offsets. `isDirty` tracks edits against the supplied snapshot and any dirty flag supplied to the host. |
| Workspace | One project folder. Use `getWorkspaceFolder` and `asRelativePath` for project paths. `workspace.textDocuments` exposes the documents supplied for this run and project files subsequently opened by the command. `workspace.openTextDocument` returns a shared document or reads a closed project text file by path or URI for review. Each closed file must be UTF-8 and at most 1 MiB. |
| File search | `workspace.findFiles` searches saved project files using a string glob or a `RelativePattern`. It skips symbolic links and supports cancellation and a result limit. Omitting the exclude pattern applies boolean `files.exclude` settings from this invocation. An explicit pattern replaces those exclusions, and `null` disables them. |
| Workspace filesystem | `workspace.fs.readFile`, `stat` and `readDirectory` read the on-disk project. The bridge checks the requested path and its resolved target against the workspace root. The file provider reports read-only through `isWritableFileSystem` and rejects writes with `FileSystemError.NoPermissions`. Use `document.getText()` for unsaved edits. |
| Configuration | `workspace.getConfiguration(section)` supplies `get`, `has`, `inspect` and `update` for individual setting keys. Defaults come from manifest `contributes.configuration` properties and the bridge's editor tab size and indentation defaults. Global, workspace and workspace-folder overrides exist only for this invocation. Updates fire `workspace.onDidChangeConfiguration`. User settings files, language overrides and persistence across commands are unsupported. |
| Workspace edits | Queue `replace`, `insert` or `delete` on a `WorkspaceEdit` using documents supplied with the command or explicitly opened through the workspace API. `workspace.applyEdit` applies the whole batch to the unsaved buffers or rejects it as a unit. Unsupported targets or overlapping edits cause it to resolve to `false`. |
| Change events | `workspace.onDidChangeTextDocument` receives the document and content changes with ranges, UTF-16 offsets, lengths and replacement text. All buffers in a workspace edit are updated before listeners run. |
| Text edits | Use `TextEdit.replace`, `TextEdit.insert` and `TextEdit.delete` with `WorkspaceEdit.set`. Inspect queued edits with `get`, `has`, `entries` and `size`. |
| Provider selection | Provider commands accept the URI of any open document supplied for this run. The host uses the requested tab for selector matching and supplies its current in-memory text. `languages.match` checks a document against language IDs, arrays of selectors and filters for language, URI scheme or glob pattern, including `RelativePattern`. |
| Formatting | `languages.registerDocumentFormattingEditProvider` registers a formatter. `vscode.executeFormatDocumentProvider` returns edits for the requested open document. `editor.action.formatDocument` applies the best matching provider's edits together, with four spaces per tab by default. |
| Hover | `languages.registerHoverProvider` and `vscode.executeHoverProvider` let extension commands query matching providers by URI and position. The host supplies `Hover` and `MarkdownString`. |
| Completion | `languages.registerCompletionItemProvider` and `vscode.executeCompletionItemProvider` support trigger characters and optional item resolution. The host supplies `CompletionList`, `CompletionItem`, `CompletionItemKind` and `CompletionTriggerKind`. |
| Code navigation | Definition, declaration, implementation and type-definition providers can return locations or location links for the requested open URI and position. For example, pair `languages.registerImplementationProvider` with `vscode.executeImplementationProvider`. The corresponding feature names are `Definition`, `Declaration`, `Implementation` and `TypeDefinition`. [Navigation tests](../tests/language-features.test.cjs) |
| References | `languages.registerReferenceProvider` and `vscode.executeReferenceProvider` request references including the declaration. |
| Document symbols | `languages.registerDocumentSymbolProvider` and `vscode.executeDocumentSymbolProvider` return symbols for the document URI. |
| Rename | `languages.registerRenameProvider` and `vscode.executeDocumentRenameProvider` take a URI, position and new name. The host calls `prepareRename` when present. Pass the returned `WorkspaceEdit` to `workspace.applyEdit` to apply it. |
| Signature help | `languages.registerSignatureHelpProvider` and `vscode.executeSignatureHelpProvider` query a URI and position with an optional trigger character. |
| Range formatting | `registerDocumentRangeFormattingEditProvider` and `vscode.executeFormatRangeProvider` return edits from the best matching provider for the supplied range and formatting options. |
| Diagnostics | `languages.createDiagnosticCollection` supports `set`, `get`, `has`, `delete`, `clear`, `forEach` and `dispose`. Retrieve results across collections with `languages.getDiagnostics(uri?)`. Subscribe with `languages.onDidChangeDiagnostics`. |
| Code actions | `registerCodeActionsProvider` and `vscode.executeCodeActionProvider` query an open document URI and range. The context includes intersecting diagnostics. The command accepts an optional action kind and resolve count. The caller chooses whether to execute an action or apply its edits. |
| Lenses and links | `registerCodeLensProvider` and `registerDocumentLinkProvider` serve `vscode.executeCodeLensProvider` and `vscode.executeLinkProvider`. Supply an optional resolve count after the URI to resolve returned items. |
| Highlights | `registerDocumentHighlightProvider` and `vscode.executeDocumentHighlights` return highlights for an open document URI and a position. |
| Helpers | Selected members of `Uri`, `Position`, `Range` (including intersection and union), `Selection`, `Disposable`, `EventEmitter`, `CancellationTokenSource`, `EndOfLine` and `env`. Provider data types include locations, symbols, signatures, completions, `SnippetString`, diagnostics and related information, code actions and kinds, lenses, links and highlights. Workspace helpers include `FileType`, `FilePermission.Readonly`, `FileSystemError` and `ConfigurationTarget`. |

Extension commands can query these [provider commands](https://code.visualstudio.com/api/references/commands) through `vscode.commands.executeCommand` during the run. The calling command decides how to use the results. For example, it can show a signature in a message or apply edits returned by a rename provider. Registrations last for that invocation only.

## Activation, identity and storage

The activation context exposes `subscriptions`, `asAbsolutePath`, `extensionPath`, `extensionUri`, `extensionMode` (Production) and `extension`. For a compiled `.js` entry, the closest package manifest inside the reviewed extension folder determines its module type. Dynamic imports of `vscode` share the API object used by CommonJS. Use Node.js 22.5 or later for the complete bridge, including glob selectors.

`extensions.all` contains the reviewed extension and any directly bundled extension dependencies. Look up an extension by ID with `extensions.getExtension(id)`. Lookup ignores case. Its metadata includes the manifest, path, URI and extension kind. After activation, `isActive` is true and `exports` holds the activation result. Calling `activate()` again reuses that result. The extension list stays fixed for the invocation.

### Use an API from a bundled extension

A command can call a helper extension shipped in its own folder. For example, a package containing `node_modules/helper/package.json` with publisher `example`, name `helper` and a local JavaScript `main` can declare these fields in the outer manifest.

```json
{
  "extensionDependencies": ["example.helper"],
  "bundleDependencies": ["helper"]
}
```

Before confirming the command, review the listed packages along with the main extension. The host activates matching helpers first. The main extension can then call `vscode.extensions.getExtension('example.helper').exports` to obtain the API returned by the helper. Each helper receives its own extension context. On exit the host cleans up activated extensions in reverse activation order, including when a command fails. [Host lifecycle tests](../tests/host-peers.test.cjs)

This lookup uses direct packages inside the reviewed folder. Both fields above must list the dependency. The host also accepts the `bundledDependencies` spelling. To approve one separately installed peer, enter its absolute local folder in the command review and choose **Review dependency folder**. Check the displayed package ID and path before confirming. The outer manifest must declare the peer ID. Sinus compares both packages against their reviewed file inventories before queuing and starting the host. Linked folders, automatic discovery, downloads and transitive resolution are unsupported. [VS Code extension manifest](https://code.visualstudio.com/api/references/extension-manifest) · [npm bundled dependencies](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#bundledependencies)

`context.globalState` and `context.workspaceState` persist JSON-serializable values between runs. Use `keys()`, `get(key, fallback)` and `update(key, value)`. An update with `undefined` removes the key. Workspace state is scoped to the project's resolved path. The context also exposes `storageUri`, `globalStorageUri`, `logUri` and their path equivalents for extension-managed files. These locations are under the Sinus profile's `extension-host` directory. Ordinary state records contain plain JSON.

## Host limits

The host exits after its reviewed command sequence. Registrations and events last until the process exits. To see a provider’s results in Serum, approve **Include provider outline**, **Show file diagnostics** or **Show hover at caret** during the review. Use the symbol list for the outline, Problems for diagnostics and Intelligence for the hover response. Native decorations, persistent language services, script-driven webviews, background activation and general browser JavaScript require additional support.

Trust applies to the Node.js process. The workspace filesystem API enforces its project and write limits only on calls through that API. An extension using Node.js built-ins has the same filesystem, process and network permissions as the user who launched Sinus.

## Add an API mapping

1. Find the first missing member used by the extension. Add a focused case in [tests/compat.test.cjs](../tests/compat.test.cjs) that calls it through `require('vscode')` and checks the observable result.
2. Implement the member in [api.cjs](../assets/compat/api.cjs). Reuse the existing document, edit builder and position conversions. For activation context or module loading, update [host.cjs](../assets/compat/host.cjs).
3. If the feature needs new editor data or a new result field, update [compat.blood](../src/extensions/compat.blood) and the host together. Sinus sends UTF-8 byte offsets for the caret and anchor. Keep that conversion at the bridge boundary.
4. From the Sinus repository root, run `node --test` on Node.js 22.5 or later. This includes the [API expansion tests](../tests/api-expansion.test.cjs). Repeat the example in Serum to check the editor integration. For Blood changes, follow the local Aorta verification steps in [AGENTS.md](../AGENTS.md).
