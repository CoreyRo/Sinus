# Command Center for agents

Use a Command Center dashboard to leave a visible record of work across agent turns. For example, when a verification run finishes, record its measured result and move the associated card to the agreed lane. Start by inspecting the dashboard with the user. Agree on the widgets the agent may update and the evidence that should trigger each change.

## Find the dashboard

Run the Sinus executable from its installed folder or use its absolute path. The following examples use Bash and `./sinus`. In PowerShell use `./Sinus.exe` with the same arguments.

```sh
./sinus --agent-help command-center
./sinus --command-center help
./sinus --command-center help card.move
./sinus dashboard list
```

Use `data.operations` and `data.widget_types` from the top-level help for discovery. For an individual operation, read `data.input_schema` from `--command-center help <operation>`. It is the same argument schema the MCP server advertises. `widget.describe` returns the current widget in `data.widget` and its kind’s permitted mutations in `data.manifest.operations`.

The default scope is **Global**. For a project dashboard, add `--project <absolute-project-path>` to each short command, or include `project` in each JSON/MCP request. Select the same scope in the desktop dock. Inspect the chosen dashboard before choosing a widget. Record its stable ID, the widget ID or alias, the available lanes or metric units, and the current revision.

Treat the project, dashboard and stable widget ID as one address. A project path must resolve to an existing local folder. Use the canonical folder on the machine running Sinus. A short command takes `--project`, while `--command-center` and MCP take `project` inside the argument object. An omitted or empty project selects Global, even when the shell is inside a repository. Explicitly choose `dashboard` on every operation except `workspace.list` when working outside Development. Scope the revision, grant and retry record to the same address.

The Development template includes the `in_flight` Kanban board, `needs_attention` card, `usage_meter` meter and `burndown` series. To flag a board item, move it to the `needs_attention` lane **on the board**. The separate card widget can hold a summary.

```sh
./sinus dashboard inspect development
./sinus widget list development
./sinus widget describe in_flight
```

## Create Release watch with an agent

The [creation request](../examples/command-center/propose-release.json) defines a release board, a meter and an automatically populated Harness runs board. The [update request](../examples/command-center/update-release.json) puts one check in review and records seven passing checks. Both files are CLI or MCP argument objects. Run these steps from a source checkout with a fresh dashboard ID.

1. **Agent** — Use `workspace.list` in the intended scope. Choose an unused `dashboard` equal to `layout.id`, a unique `request_id` and `expected_revision` of zero. For a project, include its absolute path in each request. Submit the example once. The shell commands in this walkthrough use Global. For the scoped equivalent, see [Record and verify a project reading](#record-and-verify-a-project-reading).

   ```sh
   ./sinus --command-center workspace.propose_create --stdin < examples/command-center/propose-release.json
   ```

2. **Owner** — Open the dashboard switcher in that scope and select **release-watch · pending review**. In **Permissions**, choose **Preview layout**. Check the board lanes, meter range and read-only Harness runs binding. Choose **Apply layout** to create it or **Decline** to dismiss it. The agent can inspect the dashboard after approval. If declined, send a revised proposal with a fresh request ID.
3. **Owner** — Under **Permissions**, grant write access separately to `checks` and `passed`. Supply both tokens privately to this agent’s process as a single comma-separated `SINUS_CENTER_TOKEN` value. Keep credentials out of JSON, prompts, fixtures and logs.
4. **Agent** — Run `./sinus dashboard inspect release-watch` after both grants. Copy the current revision into `expected_revision` in a working copy of the update. Use an ID unique to the observation. The PowerShell example below fills in the revision for the first sample update. Set `$sinus` to the full executable path first.

   ```powershell
   $state = & $sinus dashboard inspect release-watch | ConvertFrom-Json
   if (!$state.ok) { throw $state.error }
   $batch = Get-Content -Raw ./examples/command-center/update-release.json | ConvertFrom-Json
   $batch.expected_revision = $state.revision
   $batch | ConvertTo-Json -Depth 10 | & $sinus --command-center batch.apply --stdin
   ```

5. **Agent** — Inspect again. Expect one `check-42` card in `review` and a meter value of 7. A missing grant rejects the whole batch. On an uncertain response, resend the identical request with its original ID and revision. A retained receipt can confirm an earlier write even after its snapshot expires. A live run may advance the revision between inspection and submission. Reconcile the new state before building a different request. Each dashboard retains up to 128 receipts. For an older observation, check the current board and audit history before deciding whether to send it again.
6. **Owner** — Execute a harness in Studio. Inspect `runs` to check the run status and traced step count. The [offline integration test](../src/center/autonomous_tests.blood) runs a local fixture through the Studio graph and checks the persisted dashboard with the same operations.

Use `workspace.propose_layout` to replace an existing layout. Start from `workspace.inspect` and keep the dashboard ID and current revision. For one widget, use `widget.propose` with `dashboard`, `widget`, a complete `definition` containing the same stable ID, `expected_revision` and `request_id`. The owner previews the replacement and grants fresh write access after approval. A stale proposal requires a new review.

## Send an update

The JSON CLI accepts `--command-center <operation> --stdin`. Send one UTF-8 JSON object up to 262,144 bytes. The command prints an envelope with `ok`, `error`, `revision` and `data`. Exit code 0 indicates success. Exit code 1 carries a failure with `ok: false` and `data: null` when the process could write its response. Read `error` before using any revision. A machine write needs the observed `expected_revision` and a stable `request_id` up to 256 UTF-8 bytes. Keep both for an exact retry. If a retry reports `data.snapshot_expired`, the receipt confirms the write. Inspect the current widget to see its latest state.

For example, the [review-ready batch](../examples/command-center/review-ready.json) puts a decision in Needs Attention and closes a verified task on the same board. The [usage reading](../examples/command-center/record-usage.json) sets the meter to a measured 72. Replace the sample values, request ID and `expected_revision` with the actual observation and the revision returned by `workspace.inspect`. Save the edited example as `request.json`.

| Request file | Operation | Required widget access |
| --- | --- | --- |
| `review-ready.json` | `batch.apply` | Write access to `in_flight` |
| `record-usage.json` | `metric.record` | Write access to `usage_meter` |

[Coordinated agent operations](../examples/command-center/agent-operations.json) updates four widgets in a project dashboard. Replace the project placeholder and revision, supply grants for all four target widgets, and read the new revision after the batch succeeds.

A grant belongs to one stable widget ID. The owner supplies the token privately to the tool process through `SINUS_CENTER_TOKEN`. For a coordinated `batch.apply`, join the grants for every affected widget with commas and no spaces. Check `widget.describe` for `data.write_mode`. Use the advertised mutations for `grant` and an owner-reviewed definition for `proposal`. An authorized update to a widget untouched by a pending layout proposal preserves the proposal with the new data. The owner must preview the new revision before accepting. A write targeting a widget changed or removed by the proposal conflicts, and a batch containing that write is rejected in full.

The short CLI also supports `widget update usage_meter --value 72`, `card move task-104 needs_attention` and `metric record burndown --value 3 --label verification-104`. Each command requires the grant for the affected widget. The automatic revision and request ID on short commands suit a one-off interactive update. For repeatable agent calls, pass explicit `--revision` and `--request-id` values or use the JSON form.

Set the shell variable `$sinus` to the absolute executable path. Submit the edited batch from PowerShell or Bash.

```powershell
Get-Content -Raw ./request.json | & $sinus --command-center batch.apply --stdin
```

```sh
"$sinus" --command-center batch.apply --stdin < request.json
```

For the usage example, substitute `metric.record`. Re-read the affected widgets and confirm their resulting values. [Batch request JSON Schema](command-center-batch.schema.json)

## Record and verify a project reading

This PowerShell 7 example uses the built-in Development dashboard in one existing project folder. Run it from the project root with an absolute executable path in `$sinus`. The owner selects **Project** for that folder and supplies the `usage_meter` grant privately to this process. Substitute a measured value for 72. For a dry rehearsal, use a disposable project.

```powershell
$project = (Get-Location).ProviderPath
$widgets = & $sinus widget describe usage_meter --dashboard development --project $project | ConvertFrom-Json
if (!$widgets.ok) { throw $widgets.error }
if ($widgets.data.write_mode -ne 'grant') { throw 'This widget requires an owner proposal.' }
$sample = @{
    project = $project
    dashboard = 'development'
    widget = 'usage_meter'
    expected_revision = $widgets.revision
    request_id = [guid]::NewGuid().ToString()
    value = 72
} | ConvertTo-Json -Compress
$result = $sample | & $sinus --command-center metric.record --stdin | ConvertFrom-Json
if (!$result.ok) { throw $result.error }
$read = & $sinus widget query usage_meter --dashboard development --project $project | ConvertFrom-Json
if (!$read.ok) { throw $read.error }
if ($read.revision -lt $result.revision -or $read.data -ne 72) { throw 'Inspect the dashboard and reconcile the reading.' }
```

Keep `$sample` for a retry until the outcome is known. Starting the script again generates a new logical observation. The [offline CLI test](../src/center/agent_guide_tests.blood) uses the [usage request](../examples/command-center/record-usage.json) in two projects with identical dashboard and widget IDs. It checks that a grant from one project cannot write to the other.

## Connect an MCP client

Configure a local **stdio** server in your MCP client. Set its command to the absolute path of `Sinus.exe` on Windows or `sinus` on Linux, with the single argument `--command-center-mcp`. Run it as the OS user who owns the dashboard. The client exchanges one JSON-RPC message per line over the child process’s standard input and output.

After MCP initialization, issue `tools/list` for operation names and input schemas. Issue `resources/list`, then `resources/read` for `sinus://command-center/guide`. Use the exact arguments advertised by this installed build.

For example, a client can read the board with the following single-line request. Read `result.structuredContent` for the CLI envelope, or decode the JSON in the text block when the client only exposes text. Check `result.isError` and the envelope’s `ok`. A JSON-RPC transport or initialization failure can occur before a dashboard response exists.

```json
{"jsonrpc":"2.0","id":41,"method":"tools/call","params":{"name":"widget.read","arguments":{"dashboard":"development","widget":"in_flight"}}}
```

| Agent task | MCP tools |
| --- | --- |
| Locate and inspect a dashboard | `workspace.list`, `workspace.inspect` |
| Discover a widget and read its data | `widget.list`, `widget.describe`, `widget.read`, `widget.query` |
| Publish a value, sample or card change | `widget.update`, `widget.append`, `metric.record`, `card.create`, `card.move` |
| Apply related mutations together | `batch.apply` |
| Read previous changes | `history.query` |
| Check for changes since a cursor | `event.subscribe` (one page per poll) |
| Submit a new dashboard or change a layout | `workspace.propose_create`, `workspace.propose_layout`, `widget.propose` |

Poll `event.subscribe` over MCP or `history.query` over the CLI. For example, send `{"dashboard":"release-watch","after_revision":0,"actor":"monitor","operation":"observe","widget":"runs","limit":25}` to follow observed run changes. Save the last processed revision. After an empty page use the response revision. Keep the cursor per dashboard, project and filter set. If retention removed the earlier records, inspect current state before resuming. Successful layout approval revokes previous widget grants.

## Design a layout and choose who supplies the data

Open **Templates → Layout JSON** to preview the [usage layout](../examples/command-center/usage-layout.json). A usage value of 72 leaves 28 by formula. For a second layout, try [Release health](../examples/command-center/release-health.json). For an agent proposal, send the inner layout with matching dashboard and layout IDs. For an import, use the [versioned layout envelope](command-center-layout.schema.json). Exported cards and values may include project details. Review them before sharing.

Under **Templates**, save the parent to **Global**, switch to **Project** and save a variant under the same template ID. Changes to inherited fields follow the parent on refresh. Locally edited fields, new widgets and removed widgets stay project-specific. Check a title change in preview. Choose **Remove Project override** to return to the parent. An invalid merge keeps the last valid layout. Legacy templates without a parent link stay independent.

**Workspace history** controls how far back you can review and how many chart samples survive. Reducing retention drops the oldest records immediately. Copy any evidence you need first.

| Preset | Revisions | Audit events | Points per chart |
| --- | ---: | ---: | ---: |
| Short | 2 | 32 | 64 |
| Standard | 8 | 128 | 512 |
| Extended | 32 | 512 | 512 |

### Target a widget

Call `widget.describe` for the current definition, write mode and operation list. Use `widget.query` for a lane or bounded set of records. In a batch, use the following operations with `widget_id`. Use stable IDs when a title or alias changes. A formula, source binding or renderer can require owner review even when the kind supports an operation.

| Widget kind | Typical update |
| --- | --- |
| `kanban`, `list`, `table` | `upsert_card` with a unique ID and title, `move_card` with the destination lane, or `remove_card` with the card ID |
| `meter`, `progress` | `set_value` in the units shown by the widget |
| `line`, `bar`, `burndown` | `append_point` with a measured value and sample label |
| `text`, `card`, `panel`, `accordion` | `set_content` with a string. Use `parent` to place a child under its container. |
| `control` | `set_content` with text, a numeric string, `true` or `false` for a toggle, or a declared select choice |
| `custom` | Propose a typed visualization and publish matching JSON as a content string under a grant. [Build a custom widget](custom-widgets.md) |
| `html` | Submit the reviewed document through `widget.propose`. [Render a sandboxed widget](#sandboxed-dashboard-widgets) |
| `code_review` | Publish a proposal in a project workspace. The owner decides whether to write the file. |

In **Extension marketplace → Widgets**, select a bundled widget or paste a local package and choose **Review package**. Verify the version, permissions, initial data and destination. Choose **Install** for the first version or **Update** for its replacement. **Remove… → Confirm removal** removes its data and grants from the selected dashboard. [Package format and examples](widget-packages.md)

### Follow Studio and agent work

For exported harnesses on the same machine, configure a scoped Kanban grant and pass a private reporting profile to the runner. [Report a standalone run](standalone-reporting.md)

For a board, set `source` to `tasks` for all activity or `attention-tasks` for items requiring input. For dedicated queues use `harness-runs`, `harness-blocked`, `harness-failures` or `harness-approvals`. Each Studio report includes a run ID, status and step count. Running work appears in `in_flight`, successful work in `done` and blocked, interrupted, failed or denied work in `needs_attention`. Inspect the affected run and resolve the missing binding, permission or check in Studio before retrying. The dashboard shows the decision and excludes private prompts and replies.

Bind measurements to `in-flight`, `needs-attention`, `completed`, `burndown`, `provider-usage`, `provider-cost`, `codex-quota` or `claude-quota`. Burndown measures remaining work. Provider usage requires reported token counts. An unavailable quota or usage reading means evidence is missing. Preserve that state until a report arrives. Use the same project scope for the run, inspection and subscription.

### Review a proposed file edit

Select **Project** and add a Code review widget. With its grant, an agent can set the widget’s `content` to a JSON-encoded string containing `kind` equal to `edit_proposal`, `path` relative to the project using forward slashes, `base_sha256` as the lowercase hexadecimal SHA-256 of the original file, and `content` as the complete proposed text. Use an existing regular file up to 65,536 bytes. Publishing the proposal updates the widget. The owner selects **Review proposed edit**, checks the project path and changed lines, and chooses **Apply edit** or **Reject**. A changed base requires a fresh proposal. **Undo edit** restores the earlier text when the applied file still matches.

For a coordinated change, set the same widget's content to a JSON-encoded object with this structure. Each digest must match the existing file bytes. The widget accepts up to 16 distinct files within its usual content limit.

~~~json
{
  "kind": "edit_set",
  "files": [
    {"path": "docs/intro.md", "base_sha256": "<sha256 of current intro.md>", "content": "Introduction\n"},
    {"path": "docs/index.md", "base_sha256": "<sha256 of current index.md>", "content": "# Index\n"}
  ]
}
~~~

The owner selects **Review proposed edit**, moves through the file diffs with **Next file**, then selects the apply button on the final file (for example, **Apply 2 files**). **Reject** discards the whole proposal and leaves the files on disk as they were. The app locks the entire set and verifies file identities, original text, editor buffers and the dashboard revision before the first write. A stale file requires a fresh review. **Undo reviewed edit** checks the full set before restoring the original text.

If a write fails, the app attempts to restore each affected file and keeps the proposal available. A process or system interruption while writing can leave a partially applied set. Inspect each file before resubmitting a proposal with current base digests.

## Standing instructions

In Sinus, open **Context → Thread instructions** for the conversation that owns the work. Paste one of the following recipes and replace the angle-bracketed values with identifiers discovered in that workspace. The thread sends up to 2 KiB of instructions with each request. A recipe takes effect when an agent with access to the local Command Center acts on it. [Thread context](help.md#add-context-to-each-message)

**Maintain the Development workspace**

> Maintain my Development workspace throughout this project. Keep all active assignments in the Kanban board, update the burndown as work completes, track available model usage, and move anything requiring my input into Needs Attention. Keep the dashboard current without asking me to refresh it. Do not modify my layout without approval.

Pair this instruction with the board, burndown and usage widget IDs. Specify whether burndown means assignments remaining or an estimate such as hours. Set a usage unit and provider for each meter. Only publish values the provider actually reports.

**Keep a review board current**

> Maintain card <card ID> on dashboard <dashboard ID>, board <widget ID>. At the start of a turn, inspect the board. Move the card to <in-progress lane ID> when you start implementation, <review lane ID> when a reviewable change exists, and <done lane ID> only after the agreed checks pass. Keep the same card ID across turns. If another agent has already moved it, read the current state and reconcile it with the evidence before changing it. Report any failed update with the card ID.

**Record measured usage**

> After each completed run, record the observed <metric name> in <widget ID> on <dashboard ID>, in <unit>. Include the run identifier as the label when the widget supports samples. If the run has no measured value, leave the widget alone. After a timeout, inspect the recorded samples before retrying. Mention the measurement and its source in your handoff.

**Surface blocked work**

> When a reproducible failure blocks this assignment, move <card ID> to <needs-attention lane ID> on <board ID>. Include a short description of the failed check and the next decision in the card content if supported. Keep raw logs and credentials outside the board. When the blocker clears, verify the fix and move that same card back into its agreed lane.

## Recover from an unsuccessful update

| Situation | What to do |
| --- | --- |
| `Invalid Command Center scope.` or `Invalid dashboard request.` | Check that the project exists and its path is absolute, then repeat `dashboard list --project <path>`. Verify the dashboard ID and request ID length. Removing the project selects Global and can affect a different board. |
| `Dashboard awaiting owner review.` | Confirm the submitted dashboard ID and scope with the owner. Wait for their decision. The proposal stays hidden in agent listings during review. |
| `revision_and_request_id_required` | Include both fields in the JSON body. Copy the revision from the target dashboard in this scope. |
| `new_dashboard_requires_revision_zero_and_request_id` or `layout_id_mismatch` | Set `expected_revision` to 0 for creation, supply a new ID for this request and match `dashboard` to `layout.id`. |
| `invalid_limit` | Use a page size from 1 through 256. |
| `widget_not_found` | Inspect the same dashboard in the intended scope, then use `widget.list` to resolve the stable ID. |
| `invalid_arguments` or `invalid_batch_change` | Read the operation schema. Check duplicate fields, operation-specific change keys, and any per-change revision against the batch revision. |
| `invalid_batch_size` | Send 1 to 64 changes. Preserve all changes that must commit together in one batch. |
| `Dashboard not found.` | Run `workspace.list` with the same project path, check the ID and ask the owner whether a creation proposal was declined or is pending in another scope. |
| `Dashboard revision changed. Refresh and retry.` | Inspect the same scope again. If the observation still applies, rebuild it with the current revision and a new request ID. |
| A widget rejects the operation | Read its description and use an operation and value type advertised for that widget. Live-source and computed widgets expose their underlying observations as read-only. |
| `Permission denied for this widget or operation.` | Confirm the project, dashboard and stable widget ID. Read `widget.describe` and check the tool’s inherited grant. A rejected batch leaves all changes unapplied. After rotation, ask the owner for the current grant. |
| `Request ID unavailable.` | Consult `history.query` and inspect the target. A different payload, revision or credential can invalidate reuse. Choose a fresh ID for a new logical update. |
| A call times out | Re-read the widget and audit events. Retry the identical request while its receipt is retained. When the outcome is uncertain, reconcile the observation before attempting another append. |
| The local process or tool is unavailable | Verify the installed executable path and use its local help. Report the intended update as pending until its result can be read back. |

## Sandboxed dashboard widgets

Choose an HTML widget, enter `sandbox` in **Data source**, and paste the following fragment in **Content**. Save and choose **Render widget**. An agent can propose the same definition with `kind: "html"`, `source: "sandbox"` and the raw fragment as the `content` string. If the dashboard has a meter named `completed`, set **Computed formula** to `completed` to display its current measure.

```html
<style>:root { font-size: 18px; }</style>
<button id="inspect" aria-controls="detail">Inspect</button>
<p id="detail" hidden>Each inspection counts one local click.</p>
<script>
  const reading = widgetTitle + ' ' + valueText + '/' + maximumText;
  document.body.append(reading + ' · ' + eventId + ' · clicks ' + eventCount);
</script>
```

The raw format accepts an optional leading stylesheet and an optional trailing script. A JSON document in `content` can also carry the three sources separately.

```json
{
  "html": "<button id='more' aria-controls='info'>Details</button><p id='info' hidden>All checks passed.</p>",
  "css": ":root { font-size: 18px; }",
  "js": "const count = 40 + 2; document.body.append('Checks: ' + count);"
}
```

The packaged helper renders headings, paragraphs, lists and text, and supports panel-local disclosure buttons. The optional CSS sets the text size to a whole number from 10 through 28 px. Buttons use the native theme. The optional JavaScript accepts immutable scalar declarations, integer addition, string concatenation and one `document.body.append(expression)` call. Appended strings appear as literal text. Each click replays the initial document and its local disclosure history, up to 32 clicks before reset.

Each render receives a snapshot of this widget. `widgetTitle`, `valueText` and `maximumText` are strings. The value comes from the widget’s numeric value or its configured formula. An unavailable formula displays **Widget unavailable**. `eventId` is the last accepted local button ID or the empty string on first render. `eventCount` is its numeric click count, starting at zero. The helper receives these values over a pipe. Its interpreter exposes no filesystem, network, credentials, host commands or browser globals. Unsupported syntax rejects the entire widget. Keep the raw fragment or JSON document within 8,192 UTF-8 bytes.
