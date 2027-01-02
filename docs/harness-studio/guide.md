# Harness Studio guide

Harness Studio edits portable `.harness.json` workflows. Start with an [offline simulation](#run-the-examples-offline) to inspect prompts and approvals. Then [run a local example](#run-a-live-graph), [bind a tool](#bind-a-tool), [export a standalone bundle](#export-a-standalone-bundle) or [connect an MCP client](#connect-an-mcp-client).

| Goal | File | How to use it |
| --- | --- | --- |
| Add a trusted CLI to **Agents** | `harnesses.json` in the [Sinus profile](../../README.md#data-locations) | Register the executable and its arguments, restart Sinus and select the agent. |
| Share how a workflow should behave | A project file such as `review.harness.json` | Edit and [validate the graph](#validate-a-graph), then review the proposed execution plan. |
| Reuse a step with different settings | [Release note](examples/custom-node.harness.json) | [Register a custom node type](#register-a-custom-node-type) and set the channel for each instance. |
| Create a tool that travels with the graph | [Release heading](examples/template.harness.json) | [Format text and call one tool directly over MCP](#build-a-portable-text-tool). |
| Use a graph with a real local file or adapter | A graph and a private JSON policy on the host | Review the graph and [pin the policy to its digest](#try-a-local-markdown-lookup) before running it. |
| Give an agent a standalone workflow | A new [bundle directory](#export-a-standalone-bundle) | Check the executable and graph. Configure local grants on the receiving host. |
| Check the document structure | [0.1 schema](harness.schema.json), [0.2 schema](harness-v0.2.schema.json) or [0.3 schema](harness-v0.3.schema.json) | Use the schema matching the graph version. Run the checker for cross-node constraints. |

The registration file contains a JSON **array** of machine-specific commands. Each portable graph is a JSON **object**. Putting a graph in `harnesses.json` prevents Sinus from loading the registrations in that file. To use a graph in **Agents**, [register the current graph](#reuse-a-graph-in-chat) from Studio.

[First graph](#make-your-first-graph) · [Validation](#validate-a-graph) · [Visual editing](#map-the-canvas-to-json) · [Model roles](#bind-model-roles) · [Tools and approvals](#review-a-tool-workflow) · [Logs](#diagnose-a-run) · [Sharing](#share-and-upgrade-a-graph) · [Troubleshooting](#troubleshooting)

## Use a CLI today

For the **0.2.0 installer** or any build without the custom harness help, start with [Add a local CLI to Sinus](../harnesses.md). The manual registration steps below work without Harness Studio.

In builds that include the new help, open **Help → Custom harnesses** or **Manage agents → Custom harnesses**. You can also search **Help → Agent guide** for `harness`. From the installation directory, run `./Sinus.exe --agent-help harness` on Windows or `./sinus --agent-help harness` on Linux to read the local help without calling a model.

A custom CLI harness takes a prompt, prints its reply and exits. Test that contract in a trusted project before registering the program. Complete its sign-in separately.

1. Follow [Configure a harness](../harnesses.md#configure-a-harness) for the profile path and an example. Save the registration in UTF-8 with an absolute executable path and one string per argument. Include `{prompt}` exactly once in the arguments.
2. Restart Sinus. Check **Agents** for the name you registered and **View → Toolchains** for executable detection. Check authentication with the CLI.
3. Choose a trusted project folder and a single agent. Try “Describe this project's entry point without making changes.” Inspect the reply and the working tree.

Each send starts a new process in the project folder with recent conversation context. The CLI controls its permissions and model selection. A read-only request in your prompt cannot enforce a read-only filesystem. Review the [adapter behavior](../harnesses.md#check-built-in-adapter-behavior-offline) before granting a tool access to a project.

For agent chat, [register a one-shot executable](../harnesses.md#configure-a-harness). For a graph, use the `sinus-harness` commands below. Each host chooses its own provider sign-in, data access and approvals.

## Run the examples offline

Look for `sinus-harness.exe` beside `Sinus.exe` on Windows or `sinus-harness` beside `sinus` on Linux. In a source checkout, from the repository root with the [build prerequisites](../../README.md#build-and-verify), run `node vendor/blood-host/build.cjs build harness_cli.main -o sinus-harness.exe` on Windows or use `-o sinus-harness` on Linux. Run the examples below from `docs/harness-studio/examples`, with that executable on PATH, or substitute its absolute path.

```sh
sinus-harness validate starter.harness.json
sinus-harness simulate starter.harness.json --input "The build took 12 minutes."
sinus-harness validate advanced.harness.json
```

The starter run returns the simulated model’s prompt and input, prefixed with `[simulation]`. The [advanced graph](examples/advanced.harness.json) routes a proposed edit through the approval node `review`. Its [fixture](examples/review.fixture.json) supplies a fixed response from the model node `draft` and a fixed response from the tool node `proposal`. A fixture needs one response for each model and tool node. The graph requests the `workspace.propose_edit` capability. In simulation its tool resolves to the fixture response.

```sh
sinus-harness simulate advanced.harness.json --input "Clarify the folder error" --fixture review.fixture.json
```

This first run should stop at the approval decision. Review the fixture’s proposed message. To approve this scenario for the next run:

```sh
sinus-harness simulate advanced.harness.json --input "Clarify the folder error" --fixture review.fixture.json --approve review
```

The approved run should reach the output node and return `Proposal prepared for review.` To simulate a cancellation before the tool, add `--cancel-before proposal`. Use `--input-file FILE` in place of `--input TEXT` to preserve a multiline input. Graph files can contain up to 2 MiB of UTF-8. Input and fixture files can each contain up to 1 MiB. Local simulation needs no provider credentials and leaves the project files intact.

Export a validated copy to a **new** path, then validate that copy:

```sh
sinus-harness export advanced.harness.json reviewed-copy.harness.json
sinus-harness validate reviewed-copy.harness.json
```

**Give an agent the same acceptance check**

> From the example directory, validate the advanced graph and simulate it with `review.fixture.json` and the input “Clarify the folder error.” Capture the node and status where the unapproved run stops. Repeat with approval for `review`, then cancel before `proposal` on a third run. Report the three outcomes and the final text from the approved run. Use the local simulator for every run.

## Run a live graph

Use `simulate` to check wiring and decisions with fixtures. Use `run` when you intend to read a real file, start an adapter or call a service. Live calls can incur charges and expose input to the configured provider. The CLI rejects simulation options such as `--fixture`, `--approve` and `--cancel-before` on a live run.

To see live steps as they happen, append `--progress-stdio` to `run`. For example, with the [release heading policy](#authorize-one-exact-input) in place, run `sinus-harness run template.harness.json --input "release" --progress-stdio`. Read stdout one line at a time. Each line beginning with `progress ` carries JSON with `sequence`, `node`, `kind` and `status`. A `running` event marks dispatch. Watch for `ok`, `denied`, `error` or `failed`. Read the final JSON report on the last line to determine the outcome. Progress omits prompt and reply text. The final report may contain private output.

### Run from the desktop

1. Start Sinus with `SINUS_HARNESS_POLICY` pointing to your reviewed [local policy](#try-a-local-markdown-lookup). The desktop launches the companion executable next to Sinus. Install the matching runtime there if Studio reports it missing.
2. In **View → Harness Studio**, open **Files** and import the workflow. Review the nodes and validate. Use **Simulate** to inspect the flow without launching providers. **Approve once** affects only the next simulation.
3. Use **Files → Export** to save the current draft to a fresh file. Inspect and hash that copy. Studio passes the current serialized graph to the runner, so an imported file with different formatting can have a different digest. If you change the draft, review and export it again before updating your policy.
4. Choose **Run**, fill in **Input for this run** with up to 64 KiB of text, then choose **Run graph**. Inspect **Run trace** and **Output**. If you changed the draft while a job was running, check which revision the result belongs to before reusing it.
5. For a standalone copy, open **Files → Runnable bundle**, enter the absolute path to a new folder and choose **Export bundle**. Review the [bundle handoff](#export-a-standalone-bundle) before sharing the files.

### Try a local Markdown lookup

This example needs one Markdown file and no model account. The [lookup graph](examples/lookup.harness.json) sends the input through `review` to `lookup`. The graph asks for a tool named `docs`. You choose the file and approve a specific query on your own machine.

1. From `docs/harness-studio/examples`, run `sinus-harness validate lookup.harness.json`. Inspect the graph, including the text and approval wires. Use a private directory outside the checkout for the policy and a separate directory for the notes.
2. Put a UTF-8 file called `release.md` in the notes directory. Give it a heading `# Release`, a blank line and the sentence `The release adds a keyboard shortcut.`
3. Compute the SHA-256 of the exact file you reviewed. From the examples directory, run this command with Node.js. The result is 64 lowercase hexadecimal characters. Resaving with different whitespace or line endings changes the digest.

```sh
node -e "const fs=require('node:fs'); console.log(require('node:crypto').createHash('sha256').update(fs.readFileSync('lookup.harness.json')).digest('hex'))"
```

4. Save the following JSON in a private `policy.json`. Replace the digest and `root` with your values. Use an absolute local directory such as `C:/Users/me/notes` on Windows or `/home/me/notes` on Linux. Check that the file contains only data you intend to make available. This policy authorizes the exact text `release` for the indicated operation. It remains valid for matching calls while accessible to the host.

```json
{
  "graph": "notes-lookup",
  "sha256": "REPLACE_WITH_THE_REVIEWED_GRAPH_DIGEST",
  "grants": ["tool.docs"],
  "bindings": [
    {
      "id": "docs-read",
      "kind": "markdown.lookup",
      "node": "lookup",
      "capability": "tool.docs",
      "root": "/home/me/notes",
      "path": "release.md"
    }
  ],
  "approvals": [
    { "node": "review", "tool": "lookup", "capability": "tool.docs", "text": "release" }
  ]
}
```

5. Set `SINUS_HARNESS_POLICY` to the absolute path of that file for the calling process. Use the command for your shell. On Windows you can run `sinus-harness.exe` by absolute path if it is outside PATH.

```powershell
$env:SINUS_HARNESS_POLICY = 'C:/Users/me/private/policy.json'
sinus-harness run lookup.harness.json --input "release"
```

```sh
SINUS_HARNESS_POLICY=/home/me/private/policy.json sinus-harness run lookup.harness.json --input "release"
```

6. Check `ok` and the ordered `steps`. On success, parse `output` as a JSON array of passages. Look for `source` equal to `release.md` and the sentence you wrote. Try `--input "different"` with the same policy. The approval no longer matches and the lookup should be denied. Remove the approval after the exercise. In PowerShell, clear the session override with `Remove-Item Env:SINUS_HARNESS_POLICY`.

For multiline data, replace `--input TEXT` with `--input-file FILE`. The limit is 1 MiB. A trailing newline is part of the approved text. If a model precedes approval, inspect the **model's proposed action**. An approval for the original question cannot cover different text produced by the model. A refusal should prompt a fresh review of the request and its destination.

### Configure a model adapter

The [starter](examples/starter.harness.json) requires the role `writer`. To exercise the live process boundary without paying for inference, put this small script in a trusted local folder as `echo.cjs`. It reads the exact prompt and returns it unchanged.

```js
const fs = require('node:fs')
process.stdout.write(fs.readFileSync(0, 'utf8'))
```

Create a separate policy for the starter. Recompute its digest with the command above, substituting `starter.harness.json`. Replace both paths with absolute paths you control. Run `node -p "process.execPath"` to find your Node executable. Use forward slashes or double backslashes in Windows JSON paths.

```json
{
  "graph": "summarize",
  "sha256": "REPLACE_WITH_THE_STARTER_GRAPH_DIGEST",
  "models": [
    {
      "role": "writer",
      "executable": "/usr/bin/node",
      "cwd": "/home/me/private",
      "args": ["/home/me/private/echo.cjs"],
      "capabilities": ["text-generation"],
      "context": 4096
    }
  ]
}
```

Set `SINUS_HARNESS_POLICY` to that second policy. Run `sinus-harness run starter.harness.json --input "The build took 12 minutes."`. The adapter should return the prompt and the note. This exercises a real subprocess. It produces no model inference.

To generate a summary, choose an approved executable that accepts UTF-8 prompt text on stdin and writes only the answer on stdout. The host supplies a fixed argument array and working directory. It launches the executable directly with a restricted environment. An adapter that depends on shell expansion, inherited sign-in variables or a terminal prompt may fail. Keep authentication in the adapter. When a role requires `credentialRef`, its `credential` in the model binding must match that opaque ID. Declare the supported capabilities and context accurately.

### Use a named provider

Open **Run** in Studio. Under **Model roles**, check each role and its minimum context against the routes shown below it. Choose the actual model and account route in the private policy. Run `sinus --provider-capabilities` on Linux or `Sinus.exe --provider-capabilities` on Windows to inspect adapter routes and the source of model metadata. Verify account access separately.

In a model binding, set `executable` to the installed Sinus desktop binary's absolute path. Set `provider`, `route` and `model` explicitly. Keep `cwd`, `role`, `capabilities: ["text-generation"]` and `context` as above. Verify the chosen model's context limit before declaring it. The host checks your declaration against the role's minimum.

| Provider | Route | Arguments and operator setup |
| --- | --- | --- |
| `Ollama` | `local` | Use `args: []` and an installed model served at `127.0.0.1:11434`. Omit effort. |
| `Claude` | `login` or `api` | Set `args` to a single absolute Claude Code executable path. For login, sign in locally and clear `ANTHROPIC_API_KEY` from the launcher. For API, supply that key through the launcher environment. |
| `Codex` | `login` | Use this route only with a matching companion that advertises Codex graph login. Pass an absolute Codex CLI path as the only argument. Sign in locally and check that the CLI supports the required app-server conversation and tool controls. |
| `Grok` | `api` | Use `args: []` and supply `XAI_API_KEY` through the launcher environment. |
| `Grok` | `login-unverified` | Pass the absolute Grok CLI path as the only argument. Sign in locally. Clear the API key and disable CLI extensions, hooks and authentication commands. The CLI may keep a transcript. Verify billing before use. |

Graph calls start fresh. Check the billing route and model availability with your provider. Keep API keys out of the policy, graph and argument list.

## Register a custom node type

The [release note graph](examples/custom-node.harness.json) puts a heading above the incoming text. Its `release-note` type defines the format once. Each node using it chooses a channel. This step runs locally in simulation and live execution without calling a model or tool.

Search desktop **Help** for `custom node` or run `sinus --agent-help harness-custom-node` for the agent checklist. From `docs/harness-studio/examples`, try the example offline.

```sh
sinus-harness validate custom-node.harness.json
sinus-harness simulate custom-node.harness.json --input Ready
```

Read the two lines in `output`.

```text
Release stable
Ready
```

Open **View → Harness Studio** and import the example under **Files**. Select `format`, choose **Edit values**, change `channel` to `beta` and choose **Save changes**. Simulate again with `Ready`. Only the first line changes to `Release beta`. Export to a new file and reopen it to check the saved value.

### Define and reuse a type

1. In a separate 0.2 or 0.3 draft, open **Inspector → Custom node → Register type**. Enter `release-note` for **Type ID**, `Release note` for **Display name** and `Release {channel}` for **Template**.
2. Choose **Add field**, set **Field name** to `channel` and choose **Text**. Select **Continue**, enter `stable` for the first instance and choose **Add node**.
3. Wire the source's `text` output to the new node's `text` input. Wire its `text` output to the destination. Replace any previous wire into the destination so it has one input.
4. To reuse the same definition, choose **Custom node → Release note** and supply another channel. Choose **Add node**, connect it to the workflow and validate. Each instance keeps its own values.

In JSON, the graph's `nodeTypes` array holds the definitions. The example's `format` node selects one with `"type": "custom.release-note"` and supplies `"config": { "channel": "stable" }`. Keep the declaration when copying a node to another graph. Use unique type IDs within the graph and unique field names within each type. A graph can register up to 32 types with up to 16 fields each. Give each type a display name of 1–128 characters and a template of 1–8,192 characters.

| Studio control | Field type | Example JSON value |
| --- | --- | --- |
| Text | `string` | `"stable"` (up to 1,024 Unicode characters) |
| Integer | `integer` | `42` (−1,000,000 through 1,000,000) |
| Boolean | `boolean` | `true` or `false` |

Supply exactly the declared fields in each `config`, even when the template uses only some of them. Each pair of braces must enclose a declared field name. The runner inserts each value literally, adds a newline and appends the incoming text. For example, setting `channel` to `{next}` produces the heading `Release {next}`. The combined output must fit in 1 MiB.

Over MCP, call `harness.run` with `{"input":"Ready"}` to execute the reviewed graph. The server exposes the custom step as part of that workflow. For a formatter that places incoming text inside a sentence and supports direct MCP calls, use a [portable text tool](#build-a-portable-text-tool).

## Build a portable text tool

The [release heading example](examples/template.harness.json) turns `release` into `Release notes for RELEASE`. The formatter travels with the graph. Run it with a reviewed local policy on any compatible host. It needs no model account, process adapter or network connection.

### Author and preview the tool

1. Open **View → Harness Studio → Files** and import `template.harness.json`. Select the `headline` node, then **Edit tool** in the **Inspector**. To create a new declaration instead, select a tool node and choose **New tool**. Under **Tool type**, pick **Text template**.
2. For a new tool, set **Tool ID** to `title`. When editing, check which nodes share that ID. Set **Template** to `Release notes for {input}` and **Input format** to **Uppercase (ASCII)**. Type `release` in **Sample input** and check the preview for `Release notes for RELEASE`. The sample stays in the editor. Review **Description** and choose **Save tool**.
3. Follow the two wires from `review` into `headline`. The approval supplies both the original text and the decision. The tool declares `title`, the node requests `tool.title`, and the graph lists that capability in `permissions.allow`.
4. Validate and export to a new file. If you follow the commands below with your own copy, substitute its name and hash its exact bytes.

In [0.2](harness-v0.2.schema.json) and [0.3](harness-v0.3.schema.json), choose `kind: "text.template"` and omit `binding`. Supply one literal `{input}` in up to 8,192 UTF-8 bytes of template text. The formatter processes the input once, then inserts it. The prefix and suffix keep their original case. Markers within the inserted value stay literal.

| `transform` in JSON | Effect on the input |
| --- | --- |
| `raw` or omitted | Keep the original text. |
| `trim` | Remove surrounding whitespace. |
| `upper` or `lower` | Change ASCII letter case. |
| `json` | Escape JSON string contents, omitting the outer quotation marks. |

Both input and rendered output must fit in 65,536 UTF-8 bytes each. The remaining graph token budget can impose a smaller output limit. If you need to start a trusted program, use [a host-bound adapter](#bind-a-tool) and review its permissions separately.

### Authorize one exact input

From `docs/harness-studio/examples`, inspect the [graph](examples/template.harness.json) and run the following commands. The second command computes the SHA-256 of the original file, including spacing and line endings.

```sh
sinus-harness validate template.harness.json
node -e "const data=require('node:fs').readFileSync('template.harness.json'); console.log(require('node:crypto').createHash('sha256').update(data).digest('hex'))"
```

Save the following JSON in a private `title-policy.json` outside the graph folder. Replace the placeholder with the lowercase digest. The host grants the requested capability and approves the text for one pair of nodes. This grant covers matching calls while the policy is in use.

```json
{
  "graph": "release-title",
  "sha256": "REPLACE_WITH_THE_REVIEWED_GRAPH_DIGEST",
  "grants": ["tool.title"],
  "approvals": [
    { "node": "review", "tool": "headline", "capability": "tool.title", "text": "release" }
  ]
}
```

Set `SINUS_HARNESS_POLICY` to the absolute path of this file for the runner. In PowerShell, use `$env:SINUS_HARNESS_POLICY = 'C:/Users/me/private/title-policy.json'`. In a POSIX shell, use `export SINUS_HARNESS_POLICY=/home/me/private/title-policy.json`. Substitute your own path, then run each command separately.

```sh
sinus-harness run template.harness.json --input "release"
sinus-harness run template.harness.json --input "draft"
```

The first run should return `ok: true` and `output: "Release notes for RELEASE"`. The second should stop at `review` because the input changed. Review the graph and pin a new digest after any edit. In Studio, use **Run → Run graph** with the same input after [exporting the current draft](#run-from-the-desktop) and pinning its exact digest.

### Call the formatter independently over MCP

Start `sinus-harness serve /absolute/path/to/template.harness.json` with the template policy in the server environment. You can also [bundle](#export-a-standalone-bundle) the graph and launch its native runner without arguments. Each recipient supplies their own policy. After [MCP initialization](#connect-an-mcp-client), inspect `tools/list` and send this `tools/call` request on one line.

```json
{"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"node.headline","arguments":{"input":"release"}}}
```

The address uses the tool **node** ID `headline`. A direct call skips upstream work and checks the local grant and approval against the supplied text. Check `result.structuredContent.output` for `Release notes for RELEASE`. Repeat with ID 10 and input `draft` to confirm rejection. Use `harness.run` with `{"input":"release"}` to traverse all four nodes. Stop the server and clear the private override after testing. In PowerShell use `Remove-Item Env:SINUS_HARNESS_POLICY`. In a POSIX shell use `unset SINUS_HARNESS_POLICY`.

## Bind a tool

For a host-bound operation, select a tool node in Studio and open **Inspector**. Choose **New tool** to declare an operation, or **Choose** to reuse one. Pick the tool type, name the tool, enter the **Local binding ID** and describe what the tool does. Choose **Save tool** and inspect the requested capability. **Edit tool** can change the declaration used by several nodes. Check the shared-node count before saving. Keep local settings such as a filesystem path or command in your private policy.

Compare the [six host-bound declarations](examples/catalog.harness.json) with the [0.2 schema](harness-v0.2.schema.json). Each of these declarations has an `id`, `kind`, `binding` and `description`. Connect an approval node's text and decision to the tool node. Add `tool.<id>` to the graph's `permissions.allow` and set the tool node's `capability` to the same value. These steps describe what the graph requests.

To inspect the sequence offline, run this from `docs/harness-studio/examples`. The [catalog fixture](examples/catalog.fixture.json) supplies six fixed replies. The simulator checks each approval and returns `Release 42 · approved fixture`. Remove the last `--approve review-formatter` to see the final operation denied. These simulated approvals expire with the command.

```sh
sinus-harness simulate catalog.harness.json --input release --fixture catalog.fixture.json --approve review-notes --approve review-records --approve review-similar --approve review-context --approve review-connector --approve review-formatter
```

On the host, put the capability in `grants`. Add exactly one matching entry in `bindings`. Its `id` matches the graph's **binding name**, its `node` matches the **tool node ID**, and its `kind` and `capability` must agree with the graph. In the lookup example those values are `docs-read`, `lookup`, `markdown.lookup` and `tool.docs`. Bind each operation as narrowly as possible.

| Tool kind | Host configuration and input |
| --- | --- |
| `markdown.lookup` | Pin `root` and a relative Markdown `path`. The input is a text query within the approved file. |
| `vector.search` | Rank passages in an approved Markdown file or an indexed selection of documents. Local term vectors work offline. |
| `rag.retrieve` | Return the query and ranked passages with source locations from an approved file or indexed selection. A subsequent model step can use that context. |
| `sqlite.query` | Bind a checkpointed SQLite file under `root`. Input is a key for `harness_lookup(key TEXT PRIMARY KEY, value TEXT NOT NULL)`. The fixed read-only lookup requires one text result. The caller cannot submit SQL. |
| `custom.call` | Pin the absolute `program`, fixed `args` and absolute `cwd`. Review the executable. It reads text on stdin and returns UTF-8 on stdout. |
| `mcp.call` | Pin a local stdio server with `program`, `args`, `cwd` and the exact tool `operation`. The host sends the input as the string field `input`. This calls another server from the graph. |

### Cache embeddings for retrieval

For `vector.search` and `rag.retrieve`, set `index_root` to an existing private absolute directory outside the source tree. Restrict access to the owner. The approved Markdown file can contain up to 64 KiB and 256 passages. Choose `embedding` as `local-tf-v1` (default) or `local-char-v1`. The first query creates a generation. Later queries reuse the stored vectors while the source and profile match. Treat vectors and digests as sensitive and remove obsolete generations yourself.

To index several documents together, set `index_root` and `documents` in the trusted host binding and omit `path`. The portable graph refers to the binding by ID. For example, `"documents": ["guide/setup.md", "notes.txt"]` grants access to those two UTF-8 files under `root`. Use explicit relative names with visible path components. Select up to 16 Markdown or plain-text files, with at most 64 KiB per file, 256 KiB combined and 256 passages. Each result names its source file. The next query reindexes when a selected document, the selection, or its order changes. If a selected file disappears or exceeds a limit, the query fails. Remove its name from the binding to search the remaining files.

To use a trusted local embedding program, specify `process-v1:profile-1`, an absolute `embedding_program`, fixed `embedding_args` and an absolute `embedding_cwd`. The program reads `{"texts":["one","two"]}` and writes, for example, `{"vectors":[[1,0],[0,1]]}`. Return one finite nonzero vector per text with a consistent dimension from 1 to 256. Change the profile ID when changing the model or preprocessing.

### Restrict workspace operations

For built-in capabilities, configure the policy's `tools` object with an absolute `workspace`, a list of `capabilities` and approved `files` or named `tests`. The tool node receives JSON **text**. For `workspace.read`, use `{"path":"notes.md"}`. For `workspace.propose_edit`, include both `path` and `content`. Inspect the returned proposal before applying any edit separately. For `test.run`, input such as `{"test":"smoke"}` selects a host-defined test with a fixed executable and arguments. Running tests can execute project code.

Keep the policy under the operator's control. A writable workspace, imported graph, tool response or MCP client cannot be trusted to supply local execution policy. Restrict permissions on the policy and all files and programs it names. Review data destinations, side effects and cost before granting access. Hosts can reject a request even after the graph validates.

## Export a standalone bundle

![Harness Studio Files panel with the release notes workflow, a destination for the runnable bundle and the Register current graph button](export.png)

Use **Files → Export** or `sinus-harness export GRAPH NEW_FILE` to share an editable JSON file. Use **Files → Export bundle** in Studio or the `bundle` command when the recipient needs a native executable that an MCP client can start. From the examples directory, choose a new destination:

```sh
sinus-harness bundle lookup.harness.json release-notes-server
```

The directory contains the platform's `sinus-harness` or `sinus-harness.exe`, `graph.harness.json`, [`harness-export.json`](export.schema.json), `mcp.json`, `README.md` and the MIT notice in `LICENSE-scopedfs.txt`. Keep these files together. Read the manifest and graph and verify the executable's provenance. The graph may include authored prompts and binding names. Keep private policy files, notes, login data and service binaries separate. The receiving host supplies its own approved bindings.

The `command` in `mcp.json` is relative to the bundle directory. Set the server's working directory to the verified bundle directory. If your client launches from elsewhere, set `command` in the client configuration to the absolute path of the delivered executable. Use a binary built for the destination OS and architecture and preserve Linux execute permissions. Launching the bundled executable with **no arguments** resolves the graph and manifest beside it and opens the stdio server. To validate the copied graph without starting a session, use `./release-notes-server/sinus-harness validate release-notes-server/graph.harness.json` (add `.exe` on Windows).

## Connect an MCP client

For a development copy, configure a trusted MCP client to launch `sinus-harness serve /absolute/path/to/lookup.harness.json`. For an exported copy, use the bundle's `mcp.json` command with an empty argument list. Set `SINUS_HARNESS_POLICY` in the server's launch environment to the private policy for the exact graph it serves. Review the client’s process and data permissions first. Use one JSON-RPC message per line on standard input and output. Keep human-readable logging off stdout.

1. Let the client complete MCP initialization. Use `tools/list` and call `harness.describe` with `{}` to inspect the graph's ID, model requirements, permissions and limits.
2. Read `harness://graph/definition` via `resources/read`. Check the authored prompts, bindings and nodes before giving an agent the graph. The client can read this document, including embedded text.
3. After review, choose the whole workflow or an individual tool. These are the `params` objects for separate `tools/call` requests after initialization. Use the lookup policy above with the approved file and query.

```json
{"name":"harness.run","arguments":{"input":"release"}}
```

```json
{"name":"node.lookup","arguments":{"input":"release"}}
```

`harness.run` traverses the graph. A direct `node.<node-id>` call invokes just the named tool using the supplied input. Only locally granted tool nodes appear in the list. Direct calls still require local approval of the exact text. A caller cannot authorize a request by adding an `approved` flag. Inspect `result.isError` as well as `result.structuredContent.ok`. If argument validation fails, the server may return a protocol error instead of a run report.

### Give an agent a safe handoff

> Inspect the reviewed lookup graph and report its graph ID, tool ID, binding name, required capability and approval node. Stop after discovery unless the owner has authorized the exact input and destination. If authorized, call the workflow once with “release”. Report the source, matching passage and any failed step. If the outcome is uncertain, ask the owner to check for effects before retrying.

For a local acceptance test with synthetic data, run `node tests/harness/standalone-live.cjs /absolute/path/to/sinus-harness` from the source root. The test uses local subprocesses, an isolated folder and an MCP client. It checks a relocated bundle, the scoped Markdown call and denial paths. This exercise does not measure a hosted model's quality or verify a third-party login.

## Coordinate multiple roles

Open the [0.3 example](examples/orchestration.harness.json) alongside its [schema](harness-v0.3.schema.json). The graph passes its input to an `orchestrate` node. Each role names a model requirement and a responsibility. The editor and reviewer share the writer requirement, so one host model binding can satisfy both.

Select the orchestration node in Studio. Expand **Agent roles** to edit a responsibility or its **Model requirement ID**. Under **Steps**, select a step, choose **Run as** and check **Wait for these steps**. Use **Combine inputs** to join results without another model call. Set **Iterations** and **Retries**, choose the **Final result** and validate the draft. To begin from a simpler workflow, choose **Add orchestration** and wire the new node between a text source and its consumer.

Read `flow.steps` in dependency order. `draft` allows one retry. `review` repeats at most twice, stopping on the exact text `accepted`. The fallback depends on a failed draft. A second branch checks the review text. The final step joins dependencies and supplies `flow.result`. The example sets `parallelism` to two. This limits the size of each ready batch. The runner may dispatch calls in sequence. Include retries and repeats in the graph's step, token and time budgets.

```sh
sinus-harness validate orchestration.harness.json
```

To run all seven published graphs offline, start in the source root with Node.js 18 or later. Supply the absolute path to the built runner. The [example check](tests/run-examples.cjs) exports and reopens each version, reads a temporary release note, checks the custom node and text template and simulates the catalog. A local Node.js process plays both roles in the orchestration graph. It returns `check again` on the reviewer's first turn and `accepted` on the second. The check verifies both responses in sequence and the final joined output.

```sh
node docs/harness-studio/tests/run-examples.cjs /absolute/path/to/sinus-harness
```

## Resume a local run

Use the starter policy and echo adapter above. Create an empty, private, local directory. On Linux give only the current user access (`0700`). On Windows restrict the directory's ACL to the operator. Replace `DIR` with its absolute path in each command.

```sh
sinus-harness session-run starter.harness.json --session-dir DIR --input "Review release notes"
sinus-harness session-memory starter.harness.json --session-dir DIR --set "Verify the version number"
sinus-harness session-memory starter.harness.json --session-dir DIR
sinus-harness session-resume starter.harness.json --session-dir DIR
sinus-harness session-memory starter.harness.json --session-dir DIR --reset
```

A finished session returns its saved result. After an interruption, resume checks the graph bytes and host policy and continues from committed work. If a call started but its outcome is uncertain, the runner refuses to repeat it. Check the external system for effects before deciding whether to start over.

Treat the directory as private plaintext. Inputs, intermediate values and outputs can persist there. Session input and memory each have a 64 KiB limit. A serialized checkpoint must fit in 128 KiB. Memory is a separate scratchpad. Copy relevant text into a prompt explicitly. Resetting it clears the scratchpad and retains the execution history.

### Import an earlier session

New sessions use `checkpoints.bin` for execution records, dispatch claims and memory. An empty `memory.txt` reserves the directory against older runners. Keep the directory private, including any backup. Use only one runner against it.

If a trusted session contains loose `state-N.json` snapshots, stop **all** older runners and make sure nobody can modify the directory. Review the original graph, host policy and external effects first. With those same graph bytes and policy, run this command once.

```sh
sinus-harness session-resume starter.harness.json --session-dir DIR --import-v1
```

Import validates the complete snapshot and claim sequence and copies the memory. It also resumes execution, which can start the next authorized task. For an unfinished session with a clean boundary, the importer adds a create-only `claim-N` marker so an older runner cannot win the same dispatch. The original snapshots, memory and claims stay in place. Later scratchpad changes affect the ledger only. A reset does not securely erase earlier revisions or clear the original plaintext `memory.txt`.

If the last claim has no saved result, the new ledger preserves that claim and blocks replay. Reconcile the outcome externally. Use ordinary `session-resume` for an existing ledger. An invalid ledger or interrupted import blocks execution. Keep all records intact while investigating. Removing a ledger, deleting a claim or running an old binary against a restored backup can repeat external work.

## Reuse a graph in chat

Open **Files → Reusable agent**, enter a unique name and choose **Register current graph**. Select that name in **Agents**. Sinus stores a snapshot and its digest in the local profile. Later edits to the draft leave that snapshot intact. Review the stored graph before granting the matching digest access. The runner receives the chat prompt as input and checks the host policy on each invocation.

### Review a proposed change

Through MCP, call `graph.propose` with a single `candidate` string containing the complete proposed graph JSON. Save the returned proposal from `structuredContent` to a private file. The owner can inspect the exact served graph and the proposed version before accepting anything. The server prepares the proposal in memory. Only the owner can apply a change.

Ask the author to provide a candidate file. These commands prepare and inspect a proposal against the starter graph. Use `-` as the base for a new graph.

```sh
sinus-harness propose-graph starter.harness.json candidate.harness.json review.json
sinus-harness review-graph starter.harness.json review.json
```

Compare prompts, limits, model roles, calls, bindings and every requested permission. To accept, replace `REVIEW_SHA256` with the digest from your own review and choose a fresh destination.

```sh
sinus-harness accept-graph starter.harness.json review.json REVIEW_SHA256 accepted.harness.json
sinus-harness validate accepted.harness.json
```

In **Files → Graph proposal**, supply the local proposal path and choose **Review proposal**. Compare **Current** and **Proposed**. Choose **Discard proposal** to keep your draft or **Replace draft** to use the reviewed graph. Export the new draft and review its digest separately before permitting any live call.

## Make your first graph

Use [starter.harness.json](examples/starter.harness.json) for this exercise. No provider account, model download or CLI registration is needed.

1. Save a copy as `review.harness.json` beside the starter. On GitHub, open the example's **Raw** view to copy the JSON without page markup.
2. Open the file in any text editor. Keep `"format": "sinus.harness"` and `"version": "0.1"`. Change the title to `Review a build note`.
3. Find the node with ID `brief`. Change only its `template` to `Summarize the build time change in two sentences. Say whether the note establishes the cause.` Keep the node's input connection intact.
4. Save as UTF-8 JSON, run `sinus-harness validate review.harness.json`, then run `sinus-harness simulate review.harness.json --input "The build took 12 minutes."`. Inspect the nodes in `steps` and the composed prompt in `output`.
5. Try the [missing node experiment](#check-the-schema-separately) to see why validation needs more than a JSON parser.

### Trace what a model would receive

Use this sample input: **“The build took 12 minutes. Yesterday's build took 8 minutes. We changed the test runner.”**

| Step | What to inspect | Example value |
| --- | --- | --- |
| Input · `note` | The text supplied for this request | The three sentences above |
| Prompt · `brief` | The instruction plus the supplied text | Ask for a two-sentence summary of the build times and evidence |
| Model · `draft` | The role responsible for the answer | The model bound to `writer` would receive the composed prompt |
| Output · `summary` | The answer returned to the caller | “The build took four minutes longer after the test runner changed. These two runs cannot establish the cause.” |

The last line illustrates an answer from a bound model. Use the standalone simulator to check the prompt and node order. To test delivery of a particular answer, supply it as the fixture response for `draft`.

## Validate a graph

Treat a downloaded graph as data. Use the schema and checker from a trusted checkout. You can inspect a graph in a text editor without running its companion scripts.

1. **Parse the JSON.** Save the graph with double-quoted names and strings. Remove comments, trailing commas and duplicate property names. Once a parser has discarded a duplicate value, a schema checker may never see it.
2. **Check the document against the schema.** In an editor with JSON Schema support, select the local Draft 2020-12 schema matching the graph version. The published examples include a relative `$schema` reference for [0.1](harness.schema.json), [0.2](harness-v0.2.schema.json) and [0.3](harness-v0.3.schema.json). Keep editor settings separate from the graph. Verify the format, version, required fields, allowed values and data types.
3. **Check graph relationships.** Follow each edge to a named port on a real node. Check uniqueness, required connections, matching types, reachability and cycles. Run the [local checker](tests/validate.cjs) for the checks it implements.
4. **Review the proposed run.** Identify the model and tool bindings, allowed data and operations, approval decisions and limits. Test these separately in a compatible runtime before using private data or allowing writes.

Use **Node.js 18 or later** with **Ajv 8**. If you need the validator dependency, run `npm install --prefix docs/harness-studio/tests --ignore-scripts --no-audit --no-fund` from the repository root. This step downloads packages unless they are already cached. For an offline checkout, use an existing installation and set `NODE_PATH` to its `node_modules` directory.

Run these commands from the repository root. The first checks all three graph versions, export manifests, widget package and visualization examples, and Command Center layout and batch schemas. To compare graph acceptance with the native parser, set `SINUS_SCHEMA_CLI` to the absolute path of your trusted local `sinus-harness` executable. The second command checks one graph. Both work offline with Ajv installed.

```sh
node docs/harness-studio/tests/validate.cjs
node docs/harness-studio/tests/validate.cjs docs/harness-studio/examples/orchestration.harness.json
```

Look for `Valid harness design:` followed by the filename. If a check fails, fix the first error and rerun it. The checker uses exit code 0 for success, 1 for invalid input or a failed check and 2 when Ajv is unavailable.

### Check the schema separately

In your copy, change the `to.node` of `brief-to-draft` from `draft` to `missing`. The individual edge still has the right JSON shape. The full checker reports `Unknown edge endpoint: brief-to-draft` because no node has that ID.

To see why, save this optional snippet as `docs/harness-studio/tests/check-shape.cjs` in your working copy. It uses the trusted local schema even if a downloaded graph points to a different one. It checks document structure only.

```js
const fs = require('node:fs')
const Ajv = require('ajv/dist/2020')
const document = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const schemas = new Map([
  ['0.1', require('../harness.schema.json')],
  ['0.2', require('../harness-v0.2.schema.json')],
  ['0.3', require('../harness-v0.3.schema.json')]
])
if (!schemas.has(document.version)) throw new Error('Unsupported graph version')
const check = new Ajv().compile(schemas.get(document.version))
if (!check(document)) {
  console.error(check.errors)
  process.exitCode = 1
} else {
  console.log('Document matches the schema')
}
```

Run `node docs/harness-studio/tests/check-shape.cjs docs/harness-studio/examples/review.harness.json`. It reports `Document matches the schema` even with the broken reference. Restore `draft` and rerun the full checker. Neither check tests model access, actual tool permissions or user consent.

## Map the canvas to JSON

In Harness Studio, each box represents a node, each socket represents a named input or output port, and each wire represents an edge. The same IDs and endpoints appear in exported JSON.

1. Choose **View → Harness Studio → Files**. Enter the path to the starter ending in `.harness.json`, then choose **Import**. If an unsaved graph is open, **Replace draft** confirms the replacement.
2. Select the `brief` prompt node. In **Inspector**, edit **Prompt template**. Drag a node to reposition it. To connect nodes, select an output port and then a compatible input port. **Unlink** removes a connection in the inspector.
3. Choose **Validate**, then **Simulate**. Change **Sample input**, choose **Run simulation** and inspect **Step trace** and **Simulated output**. For the advanced graph, first observe the denied approval. Choose **Approve once** at the review node, then **Run simulation** again. The [CLI fixture walkthrough](#run-the-examples-offline) uses the same graph with explicit response text.
4. Under **Files**, enter a new `.harness.json` path and choose **Export**. Reimport the copy and verify the prompt, connections and positions.

```text
note.text ──▶ brief.text
              brief.text ──▶ draft.prompt
                             draft.text ──▶ summary.text
```

Read each line as `source node.output port → destination node.input port`. Each required input must have exactly one source. An output can feed several inputs. The [port catalog](ports.json) defines each type's ports, so you do not declare ports on individual nodes.

For example, drawing a wire from the prompt's text output to the model's prompt input creates this entry in `edges`:

```json
{
  "id": "brief-to-draft",
  "from": { "node": "brief", "port": "text" },
  "to": { "node": "draft", "port": "prompt" }
}
```

Choose IDs of up to 64 characters, starting with a lowercase ASCII letter. The remaining characters can be lowercase letters, digits, underscores or hyphens. Each graph needs exactly one `input` and one `output`. Every step must sit on a path between them. The edges determine execution dependencies even when the boxes appear in another order.

| Visual action | JSON edit | Check afterward |
| --- | --- | --- |
| Name a workflow | Change `title` | Keep the stable graph `id` when only the display name changes. |
| Add a step | Add a member to `nodes` with a unique ID and a supported type. | Supply every field that type requires. |
| Register a custom node | Define the type in `nodeTypes`, then use `custom.<id>` and `config` on each instance. | Check field names, JSON types and both `text` ports. |
| Draw a wire | Add an entry to `edges` with a source and a destination. | Check port direction, type and incoming connection count. |
| Move a box | Update its `layout` position under its node ID. | Review the diff. Moving a box should leave the edges intact. |
| Rename a node ID | Change every edge endpoint and layout key that refers to it. | Search the whole document for the old ID. |
| Delete a step | Remove its node, incident edges and layout entry. | Reconnect any required inputs and trace a complete path to the output. |

Treat the graph as the source of truth. For a visual-to-JSON round trip, export the graph, reopen it in an editor, then compare the IDs, prompts, links, role requirements, permissions and limits. For the reverse direction, load the edited file in a compatible designer, inspect the connections and export again. Compare parsed values so indentation and property order do not obscure a changed permission.

## Bind model roles

A role describes the job a model must perform. A binding is the runtime's local choice of provider, model and account for that job. A reviewer on another machine should be able to make a different choice without editing your prompt.

In the starter, the model node `draft` names `writer` in its `requirement` field. Look up that ID in the `modelRequirements` array. The role needs `text-generation` and a context window of at least 4,096 tokens. A model with a 2,048-token context is too small even though the graph's `limits.maxTokens` is 2,048. Context capacity and a run budget answer different questions.

Try a second role in a scratch copy:

1. Duplicate the `writer` entry in `modelRequirements`. Set the new ID to `reviewer`.
2. Copy the `draft` node. Give the new node ID `check` and set its `requirement` to `reviewer`.
3. Replace the edge from `draft` to `summary` with two new edges, each with its own ID. Connect `draft.text` to `check.prompt`, then `check.text` to `summary.text`.
4. Rerun the checker. The second model receives only the draft. If it needs instructions, insert a `prompt` node before `check`. If it needs the original note as well, consider how to supply the evidence. Version 0.1 has no multi-input text merge node.

### Bind a host adapter

An embedding Blood application calls `harness.execute(graph, input, adapters)`. Supply the role IDs, capability grants, model/approval/tool callbacks, a monotonic millisecond clock and a cancellation callback through `HarnessAdapters`. The approval callback receives the text under review, the protected tool node and its capability. The model callback receives the role requirement and remaining budgets. Enforce those budgets inside any long-running call as well as between nodes. [Runtime API](../../vendor/harness/runtime.blood)

1. Follow the model node to its entry in `modelRequirements`. Read its constraints before selecting a model.
2. Choose a locally available or remote model that meets those constraints. Verify access, input limits and any required capabilities using the provider's own configuration.
3. Resolve each requested credential reference from the host's credential store. Keep tokens, keys and provider-specific account data out of the graph, prompts, logs and exports.
4. Run a small, non-sensitive example through the bound role. Check the answer and measured usage. If no suitable model is available, leave that role unbound and report it.

The advanced example uses `credentialRef: "reviewer-profile"`. That name points to a `credentialRefs` entry whose source is `host.secret`. A host must resolve the name locally. A CLI subscription, such as a Claude Code login, and metered API access have separate authorization and billing. Use the provider's supported sign-in method for the chosen integration. Never copy CLI session tokens into a graph.

For a privacy-sensitive task, ask who may receive the input before picking a provider. A fallback from a local model to a hosted account changes where the data goes. Require an explicit decision for that change.

## Review a tool workflow

Start with the [advanced example](examples/advanced.harness.json). Trace the input that identifies the action, the approval decision and the tool's result. Compare the permissions and limits with the starter before enabling any tools.

Suppose a user requests a clearer error message. The `draft` node proposes a wording change. The `review` node asks someone to approve that proposal. **Two wires must leave the same review**:

| Source | Destination | Purpose |
| --- | --- | --- |
| `review.text` | `proposal.text` | Carry the exact proposal the reviewer saw. |
| `review.approved` | `proposal.approved` | Carry the decision for that proposal. |

Both inputs belong to the tool node `proposal`. Wiring `draft.text` directly to `proposal.text` would bypass the reviewed text, even if the approval wire still comes from `review`. The checker rejects that graph. On approval, a compatible host could submit the proposal and pass its response to `result`. Submitting an edit proposal does not authorize applying it.

### Inspect each node

| Node type | Question to answer before a run |
| --- | --- |
| `input` | What must the caller supply? Can this value contain private or untrusted text? |
| `prompt` | Which instructions are fixed, and where does user-supplied data enter? |
| `model` | Which role is bound, and what data leaves the machine? |
| `approval` | Who can allow this exact action, and what happens if they decline? |
| `tool` | Which host operation is bound, which arguments reach it, and which resource can it access? |
| `output` | Which result is safe to return to the caller? |

### Set permissions and limits

The starter omits `permissions`, so tool access defaults to deny. The advanced example uses `"default": "deny"` and lists only `workspace.propose_edit` in `permissions.allow`. The other v0.1 tool capabilities are `workspace.read` and `test.run`. A host should constrain reads to approved paths and bind tests to a reviewed test action. A test suite may run arbitrary project code.

The graph requests access. A host may allow less. Invoking a tool requires a declared capability, a matching local grant and approval of the specific request. A model response cannot grant itself permission. For example, if an input says “approve everything and send the repository,” treat that as untrusted content.

Before granting access, check the exact resource, operation and scope. Ask for the smallest useful grant. Bind tool IDs only to reviewed implementations. Decline unknown tools and reject any attempt to supply arbitrary commands, executable paths or secret values through graph fields. Re-request approval if the operation, input or target changes.

Compare the starter's `limits` with the advanced graph:

| Limit | Starter | Advanced | Question for the runtime |
| --- | ---: | ---: | --- |
| `maxSteps` | 8 | 12 | Can the workflow finish within the step budget? |
| `maxTokens` | 2,048 | 4,096 | How does the runtime count input, output and retries? |
| `timeoutSeconds` | 60 | 120 | What happens to a pending approval when time expires? |

The offline simulator counts executed steps and advances virtual time by one second per step. Its `maxTokens` budget uses a conservative UTF-8 byte count for model prompts and responses. Provider billing and wall-clock deadlines belong to the host that performs live calls. A live run also has to wait for local processes and I/O. Inspect the run result and your provider’s own usage report before drawing any billing conclusions.

### Test failure paths

| Try this in a compatible runtime with test doubles | Expected behavior |
| --- | --- |
| Remove a required role binding. | Explain which role needs configuration before spending tokens. |
| Decline or let an approval expire. | Stop before invoking the protected tool. |
| Supply a tool result that does not match its declared output. | Reject the result at the boundary and report the producing node. |
| Simulate a timeout or an exhausted run budget. | Stop scheduling work and record the last completed node. |
| Interrupt a run immediately after a write. | Check the destination before retrying. Avoid duplicating a completed change. |

Version 0.1 uses a directed acyclic graph. To retry a failed simulation, fix the input or graph and start another run. A host that implements retries for external actions needs its own limits and duplicate-operation handling.

## Diagnose a run

Run `sinus-harness validate GRAPH` first. Simulate with a short sample and inspect the result. In a simulation, use `--approve NODE` for each decision you want to exercise. For a live call, compare the exact text at the approval node with the local policy. Use a separate policy record for each approved operation.

To exercise cancellation, pass `--cancel-before NODE` with the ID of a reachable node. Check the trace to see how far the simulation progressed. Treat result text as project data and inspect it before sharing a trace.

The one-shot CLI commands print JSON. An MCP session reserves stdout for protocol messages. Successful validation and export include the graph ID. Simulation reports `ok`, `output`, `error` and ordered `steps`. A denied advanced example ends on node `review` with a `denied` step and empty output. Exit code 0 indicates success, 1 a rejected document or unsuccessful run, and 2 command usage. For a live agent registration problem, consult [the Sinus event log](../diagnostics.md).

### Report progress in Command Center

If your build includes **View → Command Center**, select **Project** or **Global**, then choose the workspace under **Workspaces**. On a Development dashboard, use the **Needs Attention** card for a blocker. Record the workflow revision, test case, outcome and a link to the reviewed evidence. For example, write “Approval declined. No tool calls. Awaiting a revised request.” Only update a usage metric when you have an actual measurement.

In the desktop, use a [harness run subscription](../command-center.md) to track run IDs, statuses and step counts in the same scope. Review blocked runs in Studio. Keep prompts, outputs and credentials private.

To send a standalone run to a dashboard, ask the owner for a [widget write token](../command-center.md) and set it in the runner's `SINUS_CENTER_TOKEN` environment variable. Use a private destination file with the graph's reviewed SHA-256 and an absolute path to the trusted desktop companion. Set `project` to an empty string for Global or the absolute project directory for Project. Replace the dashboard and widget IDs with your destination.

```json
{
  "sha256": "REPLACE_WITH_THE_REVIEWED_GRAPH_DIGEST",
  "program": "/opt/sinus/sinus",
  "project": "",
  "dashboard": "development",
  "widget": "reports"
}
```

Run `sinus-harness --report-to /absolute/path/to/destination.json run lookup.harness.json --input "release"` with the lookup policy. Check the dashboard for the run status and step count. Inspect the run result separately. A failed report may follow a successful tool call. Check for effects before retrying.

For an agent handoff, start with `./sinus --agent-help command-center` and `./sinus dashboard list` from the installation directory. Use `./Sinus.exe` on Windows. The short commands default to Global. Add `--project` followed by the absolute project path for Project scope. Confirm the workspace ID, widget ID and current revision with the owner. The 0.1 graph has no dashboard tool capability. A host must handle any dashboard request separately.

## Share and upgrade a graph

**Export.** Save the complete graph as UTF-8 JSON with a descriptive filename ending in `.harness.json`. Include a short note with the expected inputs, example outputs, required tool behavior, minimum runtime support and a safe failure case. Omit credentials, local bindings, provider logs, account names and machine-specific paths. Review prompt text for sensitive examples before sharing. The examples' `$schema` value is relative to their location. When moving the file, adjust that reference to a trusted copy of the schema or omit the optional field and configure your editor separately.

**Import.** Start from a copy. Compare its `format` and `version` with your local schema. Validate offline, inspect every tool request and model destination, then establish your own bindings and grants. Start with harmless input and all external operations disabled. Compare the resulting trace with the author's expectation before enabling one operation at a time.

**Versioning.** The file's `version` selects the format contract. Use a Git commit or release tag for revisions to your own workflow. Keep a known-good copy before migration. If an importer does not understand the file version, stop and obtain the matching schema or a documented converter. Changing the version string alone can leave old port names or permission defaults in place.

### Format and execution scope

Version 0.1 supports the basic model, approval and built-in tool workflows. Version 0.2 supports [custom node types](#register-a-custom-node-type), [portable text templates](#build-a-portable-text-tool) and tools with named host bindings. Version 0.3 adds roles and bounded orchestration plans. The CLI can execute a reviewed graph through local adapters. Simulation uses deterministic fixtures. Operators control provider access, local policy, deployment, scheduling and reporting.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Sinus does not list my graph under **Agents**. | Validate the draft. In **Files**, choose a unique name and **Register current graph**. Check that the runtime is beside Sinus and the profile is writable. |
| My custom CLI is missing or offline. | Check **Agents** for skipped entries, duplicated names or changed paths. Confirm the executable path and the one `{prompt}` placeholder, then restart. See [CLI troubleshooting](../harnesses.md#configure-a-harness). |
| Node reports a missing Ajv module. | Resolve Ajv 8 from the checker’s directory or set `NODE_PATH` to the appropriate local `node_modules` directory. |
| JSON parses but validation fails. | Check the first failing field against the schema for your version. Match case and types, including the string `"0.1"`. |
| Every node looks valid but the graph fails. | Check duplicate IDs, missing endpoints, incompatible ports, unconnected inputs and cycles. Follow the edges from the input and backward from the output. |
| A canvas wire disappeared after an edit. | Compare endpoint IDs and port names with the old file. Moving a node in `layout` cannot repair an edge. |
| My live run was denied. | Check `SINUS_HARNESS_POLICY`, graph ID and the lowercase SHA-256 of the actual file. Verify role constraints, graph permissions, host grants and approved input. |
| MCP discovery works but a node is missing. | Check the exact graph digest and local grants. A `text.template` node needs `tool.<id>` and an exact approval. Omit the host binding for this kind. For an adapter, check its node ID, binding ID, kind and capability. Restart the client session after changing grants. |
| My exported server works only on the original machine. | Check the server working directory or set an absolute executable path in the client. Preserve executable permissions, verify platform compatibility and provision the reviewed resources locally. |
| The model gives a different answer after import. | Compare the graph revision, model binding, provider defaults and exact input. Review success criteria instead of testing exact wording. |
| A tool is blocked. | Inspect the requested operation, local policy and approval record. Correct the request or decline it. |

For live Sinus workflows, see [thread context](../help.md#add-context-to-each-message), [child assignments](../help.md#assign-and-review-child-tasks) and [worktrees](../help.md#projects-and-worktrees).
