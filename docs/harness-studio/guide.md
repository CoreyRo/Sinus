# Harness Studio guide

Harness Studio edits portable `.harness.json` workflows. Open **View → Harness Studio** in a build that includes the editor, or use the standalone `sinus-harness` executable to validate, simulate and export a graph. A simulation takes local input and optional fixture responses. [Register a local CLI](../harnesses.md#configure-a-harness) to send live agent requests from Sinus.

| Goal | File | How to use it |
| --- | --- | --- |
| Add a trusted CLI to **Agents** | `harnesses.json` in the [Sinus profile](../../README.md#data-locations) | Register the executable and its arguments, restart Sinus and select the agent. |
| Share how a workflow should behave | A project file such as `review.harness.json` | Edit and [validate the graph](#validate-a-graph), then review the proposed execution plan. |
| Check the document structure | [`harness.schema.json`](harness.schema.json) | Give this file to a JSON Schema validator as the schema. Give it the graph as the instance. |

The registration file contains a JSON **array** of machine-specific commands. Each portable graph is a JSON **object**. Putting a graph in `harnesses.json` prevents Sinus from loading the registrations in that file.

[First graph](#make-your-first-graph) · [Validation](#validate-a-graph) · [Visual editing](#map-the-canvas-to-json) · [Model roles](#bind-model-roles) · [Tools and approvals](#review-a-tool-workflow) · [Logs](#diagnose-a-run) · [Sharing](#share-and-upgrade-a-graph) · [Troubleshooting](#troubleshooting)

## Use a CLI today

For the **0.2.0 installer** or any build without the custom harness help, start with [Add a local CLI to Sinus](../harnesses.md). The manual registration steps below work without Harness Studio.

In builds that include the new help, open **Help → Custom harnesses** or **Manage agents → Custom harnesses**. You can also search **Help → Agent guide** for `harness`. From the installation directory, run `./Sinus.exe --agent-help harness` on Windows or `./sinus --agent-help harness` on Linux to read the local help without calling a model.

A custom CLI harness takes a prompt, prints its reply and exits. Test that contract in a trusted project before registering the program. Complete its sign-in separately.

1. Follow [Configure a harness](../harnesses.md#configure-a-harness) for the profile path and an example. Save the registration in UTF-8 with an absolute executable path and one string per argument. Include `{prompt}` exactly once in the arguments.
2. Restart Sinus. Check **Agents** for the name you registered and **View → Toolchains** for executable detection. Check authentication with the CLI.
3. Choose a trusted project folder and a single agent. Try “Describe this project's entry point without making changes.” Inspect the reply and the working tree.

Each send starts a new process in the project folder with recent conversation context. The CLI controls its permissions and model selection. A read-only request in your prompt cannot enforce a read-only filesystem. Review the [adapter behavior](../harnesses.md#check-built-in-adapter-behavior-offline) before granting a tool access to a project.

A custom CLI registered in Sinus starts as a separate executable. The standalone simulator prints a structured JSON report for automation. For live integration, the host that implements a provider or tool adapter owns its sign-in, resource access and approval decisions.

## Run the examples offline

The standalone command is a separate build target. From the Sinus source root with the [platform build prerequisites](../../README.md#build-and-verify), run `node vendor/blood-host/build.cjs build harness_cli.main -o sinus-harness.exe` on Windows or use `-o sinus-harness` on Linux. Run the examples below from `docs/harness-studio/examples`, with that executable on PATH, or substitute its absolute path.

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
2. **Check the document against the schema.** In an editor with JSON Schema support, associate `*.harness.json` with the local [Draft 2020-12 schema](harness.schema.json) through the editor's file associations. Keep editor settings separate from the graph. Verify the format, version, required fields, allowed values and data types.
3. **Check graph relationships.** Follow each edge to a named port on a real node. Check uniqueness, required connections, matching types, reachability and cycles. Run the [local checker](tests/validate.cjs) for the checks it implements.
4. **Review the proposed run.** Identify the model and tool bindings, allowed data and operations, approval decisions and limits. Test these separately in a compatible runtime before using private data or allowing writes.

Use **Node.js 18 or later** with **Ajv 8**. If you need the validator dependency, run `npm install --prefix docs/harness-studio/tests --ignore-scripts --no-audit --no-fund` from the repository root. This step downloads packages unless they are already cached. For an offline checkout, use an existing installation and set `NODE_PATH` to its `node_modules` directory.

Run these commands from the repository root. The first checks the examples, port catalog and intentionally broken fixtures. The second checks only your copy. Both run locally without signing in or contacting a model.

```sh
node docs/harness-studio/tests/validate.cjs
node docs/harness-studio/tests/validate.cjs docs/harness-studio/examples/review.harness.json
```

Look for `Valid harness design:` followed by the filename. If a check fails, fix the first error and rerun it. The checker uses exit code 0 for success, 1 for invalid input or a failed check and 2 when Ajv is unavailable.

### Check the schema separately

In your copy, change the `to.node` of `brief-to-draft` from `draft` to `missing`. The individual edge still has the right JSON shape. The full checker reports `Unknown edge endpoint: brief-to-draft` because no node has that ID.

To see why, save this optional snippet as `docs/harness-studio/tests/check-shape.cjs` in your working copy. It uses the trusted local schema even if a downloaded graph points to a different one. It checks document structure only.

```js
const fs = require('node:fs')
const Ajv = require('ajv/dist/2020')
const schema = require('../harness.schema.json')
const check = new Ajv().compile(schema)
const document = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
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
3. Choose **Validate**, then **Simulate**. Change **Sample input**, choose **Run simulation** and inspect **Step trace** and **Simulated output**. For the advanced graph, first observe the denied approval. Choose **Approve once** at the review node, then **Run simulation** again. The CLI fixture walkthrough below uses the same graph with explicit response text.
4. Under **Files**, enter a new `.harness.json` path and choose **Export**. Reimport the copy and verify the prompt, connections and positions. Keep the original filepath if you want to import it again.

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

The offline simulator counts executed steps and advances virtual time by one second per step. Its `maxTokens` budget uses a conservative UTF-8 byte count for model prompts and responses. Provider billing and wall-clock deadlines belong to the host that performs live calls.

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

Run `sinus-harness validate` on the file first, then simulate a small input and inspect the JSON result. For an approval-gated workflow, start without `--approve`, then rerun with the exact approval node ID after reviewing the proposed text. A single graph can contain several approval nodes. Supply a separate `--approve` for each decision.

To exercise cancellation, pass `--cancel-before NODE` with the ID of a reachable node. Check the trace to see how far the simulation progressed. Treat result text as project data and inspect it before sharing a trace.

The standalone CLI prints JSON. Successful validation and export include the graph ID. Simulation reports `ok`, `output`, `error` and ordered `steps`. A denied advanced example ends on node `review` with a `denied` step and empty output. Exit code 0 indicates success, 1 a rejected document or unsuccessful run, and 2 command usage. For a live agent registration problem, consult [the Sinus event log](../diagnostics.md).

### Report progress in Command Center

If your build includes **View → Command Center**, select **Project** or **Global**, then choose the workspace under **Workspaces**. On a Development dashboard, use the **Needs Attention** card for a blocker. Record the workflow revision, test case, outcome and a link to the reviewed evidence. For example, write “Approval declined. No tool calls. Awaiting a revised request.” Only update a usage metric when you have an actual measurement.

A dashboard update is a separate action. Share a short, redacted summary manually or use an explicitly authorized dashboard client. Inspect the current dashboard revision and widget permissions before a write. If the revision has changed, read the dashboard again and check whether the update already landed. Never treat a card movement as permission to resume a graph.

For an agent handoff, start with `./sinus --agent-help command-center` and `./sinus dashboard list` from the installation directory. Use `./Sinus.exe` on Windows. The short commands default to Global. Add `--project` followed by the absolute project path for Project scope. Confirm the workspace ID, widget ID and current revision with the owner. The 0.1 graph has no dashboard tool capability. A host must handle any dashboard request separately.

## Share and upgrade a graph

**Export.** Save the complete graph as UTF-8 JSON with a descriptive filename ending in `.harness.json`. Include a short note with the expected inputs, example outputs, required tool behavior, minimum runtime support and a safe failure case. Omit credentials, local bindings, provider logs, account names and machine-specific paths. Review prompt text for sensitive examples before sharing. The examples' `$schema` value is relative to their location. When moving the file, adjust that reference to a trusted copy of the schema or omit the optional field and configure your editor separately.

**Import.** Start from a copy. Compare its `format` and `version` with your local schema. Validate offline, inspect every tool request and model destination, then establish your own bindings and grants. Start with harmless input and all external operations disabled. Compare the resulting trace with the author's expectation before enabling one operation at a time.

**Versioning.** The file's `version` selects the format contract. Use a Git commit or release tag for revisions to your own workflow. Keep a known-good copy before migration. If an importer does not understand the file version, stop and obtain the matching schema or a documented converter. Changing the version string alone can leave old port names or permission defaults in place.

### Format and execution scope

Version 0.1 has six node types and a single text entry and exit. Model capability declarations describe role requirements. The built-in simulator produces deterministic offline responses. A production host must supply its own model and tool implementations. Scheduling, Command Center reporting, secrets and provider bindings remain host responsibilities.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Sinus does not list my graph under **Agents**. | Only executable registrations belong in the profile. Restore the JSON array in `harnesses.json` and keep your graph in the project. |
| My custom CLI is missing or offline. | Check **Agents** for skipped entries, duplicated names or changed paths. Confirm the executable path and the one `{prompt}` placeholder, then restart. See [CLI troubleshooting](../harnesses.md#configure-a-harness). |
| Node reports a missing Ajv module. | Resolve Ajv 8 from the checker’s directory or set `NODE_PATH` to the appropriate local `node_modules` directory. |
| JSON parses but validation fails. | Check the first failing field against the schema for your version. Match case and types, including the string `"0.1"`. |
| Every node looks valid but the graph fails. | Check duplicate IDs, missing endpoints, incompatible ports, unconnected inputs and cycles. Follow the edges from the input and backward from the output. |
| A canvas wire disappeared after an edit. | Compare endpoint IDs and port names with the old file. Moving a node in `layout` cannot repair an edge. |
| A runtime cannot start. | Verify support for version 0.1, resolve each role and credential reference locally, then check limits and grants. |
| The model gives a different answer after import. | Compare the graph revision, model binding, provider defaults and exact input. Review success criteria instead of testing exact wording. |
| A tool is blocked. | Inspect the requested operation, local policy and approval record. Correct the request or decline it. |

For live Sinus workflows, see [thread context](../help.md#add-context-to-each-message), [child assignments](../help.md#assign-and-review-child-tasks) and [worktrees](../help.md#projects-and-worktrees).
