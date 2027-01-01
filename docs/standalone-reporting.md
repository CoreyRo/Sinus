# Report a standalone run to Command Center

Use this when an exported harness and Sinus run on the same machine. In Command Center, create a manual Kanban widget with the lane IDs `in_flight`, `needs_attention` and `done`. Enable agent updates for that widget and put its grant in the launcher's `SINUS_CENTER_TOKEN` environment variable.

Create a local JSON file outside the export. Use the absolute path of your installed Sinus executable and the exact dashboard and widget IDs. Set `project` to the absolute project folder for a project dashboard or `""` for a global dashboard. The `sha256` field contains the lowercase SHA-256 digest of the exact bytes of `graph.harness.json`. Compute it with `Get-FileHash -Algorithm SHA256` on Windows or `sha256sum` on Linux.

```json
{
  "program": "/opt/sinus/sinus",
  "project": "",
  "dashboard": "development",
  "widget": "in_flight",
  "lease": true,
  "sha256": "replace-with-the-64-lowercase-hex-digest"
}
```

Pass the profile path as the first option. Use your own installed executable paths. The ordinary host policy still supplies model and tool permissions.

```sh
./sinus-harness --report-to /absolute/report.json run graph.harness.json --input-file input.txt
```

For a bundled MCP server, add `["--report-to", "/absolute/report.json"]` to the launcher's local arguments. The bundled executable finds its sibling graph and reports each `harness.run` call. For a named graph use `--report-to /absolute/report.json serve /absolute/graph.harness.json`. The prefix also works with `agent-run`, `session-run` and `session-resume`. Each execution attempt, including a resumed attempt, gets a new card.

The runner uses the local Sinus CLI to write a running card and then update the same card with the outcome and traced step count. Failed, blocked and denied approval outcomes appear in `needs_attention`. A revoked grant or an unavailable dashboard generates a message on stderr. The harness keeps its normal execution result and exit status. With `lease: true`, the runner holds a private local file lock through the final dashboard acknowledgement. Sinus checks that lock during dashboard refreshes, including while the panel is closed, and on Command Center reads and subscriptions. A released lease with a matching running card moves to `needs_attention` as **Stale**. It means the runner stopped reporting before Sinus acknowledged an outcome. A busy runner keeps its lock throughout long tool and model calls.

Lease evidence is specific to the project, dashboard, widget, run and widget grant. If the grant is revoked or the marker is missing, replaced or unreadable, the card retains its last acknowledged state. With leases disabled, interruption can leave a running card in flight.

Studio runs use Studio's native reporting. Exported bundles contain the graph, runner, launch configuration and instructions. Keep the reporting profile, scoped token and model policy in the launcher's private configuration. The reporting payload contains only the routing fields, a generated run ID, outcome and step count.
