# Diagnose Sinus from a terminal

Use the local guide to identify the expected behavior, then check recent events for the operation that failed. These commands read local files and work offline. They launch no model, make no provider call and upload no logs.

## Look up the task

Open **Help → Agent guide** in Sinus or run the commands below from the folder containing the executable. Start with one keyword. Narrow the results with a second term from the matching topic. For a script or coding agent, use the read-only commands below.

~~~text
Sinus.exe --agent-help [query]
Sinus.exe --agent-log [component] [--limit N] [--event code] [--result code] [--session N] [--id N] [--run N]
sinus --agent-help [query]
sinus --agent-log [component] [--limit N] [--event code] [--result code] [--session N] [--id N] [--run N]
~~~

The brackets indicate an optional argument. Omit them when you run the command.

~~~powershell
$guide = ./Sinus.exe --agent-help worktree | ConvertFrom-Json
if ($guide.error) { throw $guide.error }
$guide.topics | Select-Object id, title
$guide.topics | Select-Object -First 1 | Format-List title, steps, verify, errors
~~~

On Linux, run `./sinus --agent-help worktree`. Omit the query to list all topics. Quote a phrase such as `"pull request"` to pass it as a single argument.

The guide returns one JSON object with schema `pulse.help.v1`. Each topic has an `id`, `title`, `tags`, ordered `steps`, checks in `verify` and common `errors`. Search looks for all the words within a single topic. A match can span different fields. An empty `topics` array with no `error` means the search matched nothing. If the response reports a guide error, check that the installation includes the matching [docs/agent-help.json](agent-help.json).

## Find the latest operation

Run `./Sinus.exe --agent-log` on Windows or `./sinus --agent-log` on Linux to read the latest 30 valid records. Choose a window of 1 to 1,000 with `--limit`. Sinus applies all filters before taking that many results from the current and previous files. Output runs from oldest to newest, with one JSON object per line.

Place the optional component first. Use exact lowercase codes for `--event` and `--result`. Use unsigned decimal values for `--session`, `--id` (correlation ID) and `--run` (child attempt). If you repeat a flag, the last value wins.

~~~bash
./sinus --agent-log --event credentials --limit 100
./sinus --agent-log models --event model --result failed
./sinus --agent-log ollama --event model --result missing
./sinus --agent-log --event usage --result missing
./sinus --agent-log --session 3156 --id 73 --run 2
~~~

Credential events cover model token changes, reported Hugging Face access denials, Codex account sign-in checks and dictation access failures. A rejected token or access check can also indicate insufficient permissions. Model events cover library requests, including empty search results. A successful built-in turn with missing usage means the adapter did not report counts. Streaming fragments produce no turn outcome. A generic CLI failure can have several causes and is recorded as `turn` with result `failed`.

| Investigate | Guide query | Component filter |
| --- | --- | --- |
| A language server problem | `intelligence` | `lsp` |
| A GitHub change | `github` | `github` |
| A source control operation | `source-control` | `git` |
| An interactive Blood chat | `aorta` | `aorta` |

For example, if the GitHub panel showed an unexpected result, inspect the recent GitHub operations without repeating the action.

~~~powershell
$events = @(./Sinus.exe --agent-log github | ForEach-Object { $_ | ConvertFrom-Json })
$events | Select-Object sequence, event, result, duration_ms
~~~

To check a Codex turn, find the latest event with a nonzero correlation ID and match its session, component, ID and run number. A conversation can have multiple ordinary turns with the same ID. Compare sequence numbers to locate the latest start and outcome. For a child retry, change just `--run` to compare attempts within that session. After a restart, omit `--session` and compare the session values in the results.

A missing Ollama tag produces a failed turn and a `model` event with result `missing`. A successful turn can report a separate `usage` outcome. Match those records with the same identifiers. Child retries increase the run number even when the agent and child conversation stay the same. Because writes are best effort, a start or outcome can appear alone.

~~~powershell
$turns = @(./Sinus.exe --agent-log codex --event turn --limit 100 | ForEach-Object { $_ | ConvertFrom-Json })
$last = $turns | Where-Object correlation_id -gt 0 | Select-Object -Last 1
if ($last -and $last.correlation_id) {
    $turns |
        Where-Object { $_.session -eq $last.session -and $_.correlation_id -eq $last.correlation_id -and $_.run_id -eq $last.run_id } |
        Select-Object sequence, component, run_id, event, result, duration_ms
}
~~~

On Linux, inspect the JSON lines directly with `./sinus --agent-log github`. With `jq` installed, print just the fields you need.

~~~bash
./sinus --agent-log github | jq -c '{sequence, event, result, duration_ms}'
~~~

## Handle command results

Check `$LASTEXITCODE` in PowerShell or `$?` in a Linux shell immediately after running Sinus. For a pipeline in Bash, check `${PIPESTATUS[0]}` immediately afterward.

| Exit code | Interpretation |
| --- | --- |
| `0` | The query ran. A guide search can have zero matches. The log can produce empty output. |
| `1` | The guide is unavailable or Sinus could not write to standard output. Check for `guide_unavailable` and verify the bundled guide. |
| `2` | `invalid_arguments` or `unknown_component`. Check the lowercase component, filter codes, numeric ranges and missing values. Help accepts one optional query of up to 256 bytes. |

On error, check the JSON `error` field before interpreting the response as an event. A successful log query prints JSON Lines. The CLI supports the following exact component codes.

- **Sinus and editing** — `app`, `chat`, `editor`, `lsp`, `terminal`, `debugger`, `workspace`, `extensions`, `help`, `scheduler`.
- **Source control** — `git`, `github`.
- **Agent sessions** — `codex`, `claude`, `grok`, `cursor`, `copilot`, `devin`, `opencode`, `pi`, `custom`, `aorta`, `ollama`. Older Blood chat records appear under `aorta`.
- **Model library and voice** — `models`, `dictation`.

The CLI emits only timestamps, identifiers, durations and predefined codes. Prompts, replies, credentials, file paths and terminal output stay out of the event stream.

## Read a record

| Field | Meaning |
| --- | --- |
| `timestamp_unix_s` | Time of the event in whole seconds since the Unix epoch |
| `session` | Identifier for the Sinus session that produced the event |
| `sequence` | Record order within the session, useful when events share a timestamp |
| `component` | Subsystem that reported the event. Use this code for the CLI filter. |
| `event` | Operation or stage |
| `result` | Outcome reported for that stage |
| `correlation_id` | Identifier linking records for a related operation. Zero means the event has no assigned ID. |
| `duration_ms` | Recorded elapsed time in milliseconds. Zero can also mean the event has no timing. |
| `run_id` | Child assignment attempt. Use with session and correlation ID to distinguish retries. Ordinary turns and older records use zero. |
| `dropped_before` | Writes missed by this process since its last successful append. Older records use zero. |

When `$last` contains a record, use `[DateTimeOffset]::FromUnixTimeSeconds($last.timestamp_unix_s).ToLocalTime()` in PowerShell to compare an event with the time you saw the problem.

## Check for missing records

Sinus keeps the log in its [user data folder](help.md#privacy-and-local-files).

- Windows uses `%LOCALAPPDATA%\Pulse`.
- Linux uses `$XDG_DATA_HOME/pulse` for an absolute XDG data path and `~/.local/share/pulse` otherwise.

Before a write would exceed 1 MiB, Sinus rotates `events.jsonl` to `events.jsonl.1` and starts a new file. The next rotation replaces the older copy. The reader skips invalid records and returns only the fields above.

If you see no matches, remove the filters, increase the limit and check the operating-system account. A clean profile can return zero lines with exit code 0. When another writer holds the lock or the file is unavailable, Sinus counts missed writes in memory and reports the count on its next successful write. If the process exits first, those misses remain unrecorded. Check unfiltered results for `dropped_before`.

Set `SINUS_AGENT_LOG=0` before starting the desktop app to disable new diagnostic writes. For example, use `$env:SINUS_AGENT_LOG='0'` in PowerShell or `SINUS_AGENT_LOG=0 ./sinus` on Linux. Existing records stay readable. To clear them, close all instances and remove both event files from the user data folder.

For a support report, include the Sinus version, operating system, guide topic, expected result and relevant event codes. Share only the fields you need. Conversation history, source files, terminal transcripts, provider credentials and private project paths can stay on your machine.

## Reproduce the offline checks from source

With the pinned compiler and dependencies installed, run `blood test -k "agent log" --offline` in the source folder. The tests use temporary profiles and synthetic replies. The concurrent writer test holds the real sibling lock, checks three missed writes in a second worker and releases it before rotation. The first writer’s timeout and successful retry span the two files. The test verifies that a second session with the same conversation and attempt numbers stays out of the first session’s trace.

The privacy test searches the stored JSON Lines and the filtered export for fixture prompts, tokens, model names, transcripts and private file names. It also checks that each failure remains searchable by code. These checks require no signed-in account, audio device or running provider.
