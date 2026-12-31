# Sinus local webview

This is a reduced fork of [https://github.com/jimnguyendev/cyclops](https://github.com/jimnguyendev/cyclops/tree/5fd187e9ff23af1f69880e17a15e465b0f3c7d44), Cyclops 0.14.1, at commit 5fd187e9ff23af1f69880e17a15e465b0f3c7d44.
The upstream [MIT license](LICENSE) accompanies the source and the installed helper.
The rest of Sinus keeps its own license.

## Scope of the fork

The compiler is Blood 0.0.28. To verify in a standalone checkout, run
`blood test --offline` here. From the Sinus root use
`node scripts/build-webview.cjs` and `node scripts/tests/webview-package.cjs PATH_TO_HELPER`.
These builds use a private offline workspace and the local toolchain.

- src/tokens.blood is Cyclops's HTML tokenizer, including its actual tag,
  attribute, text, reference and numeric decoding logic. The fork retains
  repeated attributes so the policy can reject duplicates. It replaces the
  name lookup with five hand-written XML names. The entity generator and
  WHATWG data table are omitted.
- src/tags.blood retains upstream's Tag and tag_of definitions. src/attr.blood
  contains only the Attr value declaration from src/dom/dom.blood.
- src/panel.blood builds a strict, parent-linked tree from Cyclops tokens.
  src/main.blood is a one-request JSON adapter using only SystemStdio.
  No upstream scripts, page runner, V8, FFI, TLS, ambient file or network APIs
  are built. This is a restricted native panel renderer. It supports the restricted
  activation subset below and uses a purpose-built document tree.
  Selecting a button only changes this document's state.

## Local protocol

Supply one UTF-8 JSON request on stdin and close it. There are no arguments.
Use version 1, kind panel, a virtual relative entry (never opened), source
containing at most 8192 bytes of HTML and an ordered events array with at most
32 visible button IDs. The response contains version, ok and nodes. A failed
request returns ok=false and no nodes. Both channels have a 65536-byte ceiling.
Every action is replayed from the initial document. The user can disclose
real content, for example:

~~~html
<button id="more" aria-controls="info">More</button>
<div id="info" hidden><p>Details</p><button id="flag">Flag</button></div>
~~~

Initially only More [off] appears. Sending ["more"] reveals Details and Flag
[off]. Sending ["more","flag"] sets Flag [on]. A second "more" collapses the
region. Sending "flag" while it is hidden, or an unrecognized action, rejects
the request. The child returns inert text, headings, and button labels with
opaque IDs. The parent validates these values again. No event contains a
command, path, URL, callback source or operating-system action.

## Reproducible local fork

Keep a private local clone named cyclops and an upstream remote pointing to
https://github.com/jimnguyendev/cyclops.git. The Sinus-specific subtree on the local branch
sinus-reviewed-standalone is exported into vendor/sinus-webview. To reproduce
the fork from a local checkout of the pinned upstream commit, create a branch at
5fd187e9ff23af1f69880e17a15e465b0f3c7d44, copy this entire directory into sinus-webview at the
clone root, and stage only that directory. Upstream source and tools need
no execution. For an update, review the new local commit and license first,
then run the following from the fork's sinus-webview directory with PowerShell 7.
The helper regenerates only the three derived source files after checking the MIT notice.
It never fetches, installs or executes the upstream project.

~~~powershell
pwsh -NoProfile -File ./refresh.ps1 -Commit <reviewed-full-commit>
~~~

Review the diff, update the pin above and in refresh.ps1, run the local parser,
denial and disclosure tests on both systems, and export the subtree to the
vendor directory including license, this note and the update helper. Always
compare the exported files byte-for-byte. Keep any upstream license changes
under separate review before distribution.

## Browser-only activation in Sinus

Sinus adds a purpose-built interpreter for a restricted JavaScript subset in
src/worker.blood. It uses the native helper's one-request process, offline
capabilities and channel limits described above. This code was written in
Blood for Sinus. It does not link Cyclops's V8 bridge or claim a full VS Code
worker environment. The panel grant alone cannot authorize activation.

After a separate browser-command review, the desktop sends the same versioned
request with kind set to "browser", entry a virtual .js, .mjs or .cjs file,
source the exact reviewed module, command the approved command ID, and events
an array. For legacy panel requests command is absent or empty. The interpreter
parses the entire module into declarations and a callback before activation.
The module can capture immutable strings and bounded decimal integers. Addition
works left to right and becomes concatenation on encountering a string.
Exactly one command must be registered and match the reviewed ID. An activation
can subscribe that registration through context.subscriptions.push. A callback
returns an inert text message or supplies a panel to the same HTML policy.

~~~js
const vscode = require('vscode');
exports.activate = function (context) {
    const label = 'Local ';
    context.subscriptions.push(vscode.commands.registerCommand('demo.show', () => {
        const n = 4 + 5;
        vscode.window.showInformationMessage(label + n);
    }));
};
~~~

The registration above responds to demo.show with a single text node, Local 9.
Other accepted forms are a named activate function exported using
module.exports = { activate }, a module.exports.activate assignment and an
ES module with import * as vscode from 'vscode' and export function activate.
The only other application call is a local panel creation with two literal
labels, view column 1 or vscode.ViewColumn.One, and no options, {} or
{enableScripts:false}. A following assignment to that local panel's webview.html
runs the constrained Cyclops projection. No command response contains code.

The grammar bounds token count at 1024, const declarations at 32 per scope,
identifier size at 64 bytes, addition chains at 32 atoms, integers at the
safe JavaScript integer ceiling and all bindings together at 16384 bytes.
Loops, recursion, arbitrary function calls, dynamically chosen imports or
properties, Node built-ins, platform objects, project access, executable page
scripts and browser-only APIs outside this subset all fail closed. No source
string reaches an external evaluator. The interpreter has no I/O effect.
The stdio wrapper does not attempt to secure another JavaScript engine.
