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

The Development template includes the `in_flight` Kanban board, `needs_attention` card, `usage_meter` meter and `burndown` series. To flag a board item, move it to the `needs_attention` lane **on the board**. The separate card widget can hold a summary.

```sh
./sinus dashboard inspect development
./sinus widget list development
./sinus widget describe in_flight
```

## Send an update

The JSON CLI accepts `--command-center <operation> --stdin`. A response contains `ok`, `error`, `revision` and `data`. Check `ok` before consuming `data`. A write carries the dashboard revision the agent inspected and a stable `request_id` for this logical update. Keep the same ID when resolving whether a request already succeeded.

For example, the [review-ready batch](../examples/command-center/review-ready.json) puts a decision in Needs Attention and closes a verified task on the same board. The [usage reading](../examples/command-center/record-usage.json) sets the meter to a measured 72. Replace the sample values, request ID and `expected_revision` with the actual observation and the revision returned by `workspace.inspect`. Save the edited example as `request.json`.

| Request file | Operation | Required widget access |
| --- | --- | --- |
| `review-ready.json` | `batch.apply` | Write access to `in_flight` |
| `record-usage.json` | `metric.record` | Write access to `usage_meter` |

A grant belongs to one stable widget ID. The owner grants access in Sinus and supplies the token privately to the tool process through `SINUS_CENTER_TOKEN`. Use that ID for every mutation in the batch. To maintain a second widget, use its own grant and the current dashboard revision. A layout proposal goes to the owner for review in Sinus.

The short CLI also supports `widget update usage_meter --value 72`, `card move task-104 needs_attention` and `metric record burndown --value 3 --label verification-104`. Each command requires the grant for the affected widget. The automatic revision and request ID on short commands suit a one-off interactive update. For repeatable agent calls, pass explicit `--revision` and `--request-id` values or use the JSON form.

Set the shell variable `$sinus` to the absolute executable path. Submit the edited batch from PowerShell or Bash.

```powershell
Get-Content -Raw ./request.json | & $sinus --command-center batch.apply --stdin
```

```sh
"$sinus" --command-center batch.apply --stdin < request.json
```

For the usage example, substitute `metric.record`. Re-read the affected widgets and confirm their resulting values. [Batch request JSON Schema](command-center-batch.schema.json)

## Connect an MCP client

Configure a local **stdio** server in your MCP client. Set its command to the absolute path of `Sinus.exe` on Windows or `sinus` on Linux, with the single argument `--command-center-mcp`. Run it as the OS user who owns the dashboard. The client exchanges one JSON-RPC message per line over the child process’s standard input and output.

After MCP initialization, issue `tools/list` for operation names and input schemas. Issue `resources/list`, then `resources/read` for `sinus://command-center/guide`. Use the exact arguments advertised by this installed build.

For example, a client can read the board with the following single-line request. The tool result carries the same JSON response as the CLI inside its text content.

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
| Submit a proposed layout for review | `workspace.propose_layout` |

For `event.subscribe`, save the last processed event’s revision and pass it as `after_revision` on the next poll. History retains up to 128 audit events. If you have missed older events, inspect current widget state before continuing. A successful layout approval revokes the previous widget grants.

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
| The target or alias cannot be resolved | List the dashboards, inspect the selected dashboard and obtain its current widget IDs. Ask the owner to choose if several are plausible. |
| The update refers to an earlier revision | Read the dashboard again. Check whether another participant already applied the intended change. Rebuild the request against the new revision only if it still makes sense. |
| A widget rejects the operation | Read its description and use an operation and value type advertised for that widget. Live-source and computed widgets expose their underlying observations as read-only. |
| Permission is denied | Check the dashboard scope, the stable widget ID and the widget grant inherited by the process. After revocation or rotation, request the current grant from the workspace owner. |
| The request ID is unavailable | Read the target and history. Use a fresh ID for a different logical change. For a retry of the original change, keep the original ID and payload. |
| A call times out | Read the widget or its history before repeating a write. A sample append can create a second observation. |
| The local process or tool is unavailable | Verify the installed executable path and use its local help. Report the intended update as pending until its result can be read back. |
