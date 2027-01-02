# Add a local CLI to Sinus

Looking for **View → Harness Studio**? Use the [workflow guide](harness-studio/guide.md) to validate a graph, configure live bindings and share a bundle over MCP. The instructions here register a command that prints one answer and exits. An MCP server stays open for protocol messages.

Use a manual harness when you have a trusted local executable that can take one prompt as an argument, print its answer as plain text, and exit. Complete the CLI's normal sign-in first. Each send starts a process in the project folder and passes recent chat context with your message. Sinus does not resume a CLI session for manual harnesses.

## Use the Aorta tab

Sinus has a dedicated launcher for [Aorta](https://github.com/CoreyRo/Aorta#readme), the interactive Blood coding CLI. The Windows x64 setup uses Aorta 0.3.2. Skip the JSON adapter steps below for this tab.

On Linux x64, use a trusted local Linux build. Sinus checks `$HOME/.local/bin/aorta` first, then absolute directories in PATH for a native ELF executable named `aorta`. Install the executable itself at one of those paths. Run `AORTA_NO_UPDATE_CHECK=1 "$HOME/.local/bin/aorta" doctor` (substitute your absolute install path if needed) and confirm the compiler is Blood 0.0.30. Restart Sinus after changing the installation.

1. On Windows, Sinus checks `%LOCALAPPDATA%\Programs\Aorta\aorta.exe`, then the migrated installation at `%LOCALAPPDATA%\Programs\Artery\aorta.exe`, then PATH. In PowerShell, check the default installation with `& "$env:LOCALAPPDATA\Programs\Aorta\aorta.exe" version`. For a PATH install, use `Get-Command aorta.exe -CommandType Application` and `aorta version`. For a local build, follow the [Windows setup](runners.md#windows-provisioning). Restart Sinus after changing PATH.
2. Start Sinus with the environment you use for Aorta. Check the [provider setup](https://github.com/CoreyRo/Aorta#pick-your-model) before starting a session. Sinus inherits the existing provider configuration. Leave provider credentials in your CLI or provider settings.
3. In Sinus, enter the full path of a trusted local folder containing `package.blood` or `workspace.blood`. Select **Local**. If the conversation is locked to **Worktrees**, choose **File → New conversation** first.
4. Open **Agents** and toggle **Aorta** to show its tab. Select the **Aorta** tab to open the panel. Choose **Start chat** when you’re ready to run `aorta chat` in the integrated terminal.
5. Read the terminal output. At the chat prompt, type one line in **Message Aorta** and press **Enter**. Sinus starts the process without sending your conversation draft. A request can transmit project files and compiler diagnostics to your provider and incur charges.
6. When an edit is proposed, inspect the changes. Choose **Apply edit** to accept that proposal or **Decline edit** to skip it. Each new edit requires a fresh decision. Typing y or n at a chat prompt sends that text as a message. The typing field returns when Aorta asks for the next message.
7. Choose **Earlier** to read previous output and **Later** to return to the newest prompt. Sinus shows reply and decision controls only at the latest live prompt. To finish, enter `/exit` at the chat prompt or select **Stop chat**. Switching threads, changing projects or disabling the tab ends the session.

The Aorta session uses the local project folder. **All agents** broadcasts, scheduled prompts and worktree routing exclude Aorta. To hide the tab, toggle **Aorta** in **Agents** again.

## Check built-in adapter behavior offline

The `adapter matrix` tests build commands and decode synthetic replies through the same code that handles completed CLI turns. They check the project folder, literal prompt, session routing, selected model where supported, and the permission flags below. They also exercise failed exits, timeouts, incomplete responses, private messages and malformed event streams. They run without launching the CLIs or contacting a provider.

| CLI | What happens on a follow-up | Requested permission or tool policy |
| --- | --- | --- |
| Codex | Resume the thread ID from the event stream. | Read-only sandbox |
| Claude Code | Resume the session ID from the result or the one allocated at launch. | Plan mode |
| Grok | Resume the returned or allocated session ID. | Plan mode with subagents disabled |
| Cursor | Resume the session ID from a successful result. | Ask mode |
| Copilot | Reuse the allocated session ID. | View tool only, with writes, shell, URL and memory denied |
| Devin | Include recent messages for Devin with each question. | Ask command |
| OpenCode | Pass the session ID from the event stream. | Plan agent |
| Pi | Reuse the allocated session ID. | Read, grep, find and list tools, with extensions and MCP disabled |

When a fork starts a fresh session, Sinus adds recent messages addressed to that agent, including broadcasts the agent received. The replay budget covers up to 128 previous messages and 20,000 bytes including labels and the current question. Sinus always keeps your full question. Failed and demo messages are excluded. A failed reply cannot replace the last successful session.

These checks cover the arguments Sinus supplies and the replies it accepts. CLI versions, sign-in, provider-side session behavior and enforcement of each CLI’s permissions require separate checks on an installed, authenticated CLI. Aorta’s interactive tab has separate tests for stale prompts, duplicate approvals and declined edits.

## Configure a harness

1. Locate the installed executable. For example, run `Get-Command droid.exe -CommandType Application | Select-Object -ExpandProperty Source` in PowerShell or `command -v droid` in a Linux terminal. On Linux, choose an absolute path to a file with execute permission. If the executable is outside your PATH, locate it in the installation folder. Check that the path points to the CLI you intend to run.
2. On Windows, create or edit `%LOCALAPPDATA%\Pulse\harnesses.json`. On Linux, use `$XDG_DATA_HOME/pulse/harnesses.json` when XDG_DATA_HOME is set to an absolute path, or `~/.local/share/pulse/harnesses.json` otherwise. Keep all entries in a single JSON array. Give each entry a distinct display name and replace the example path below with the absolute path on your computer. For example, use `"/opt/factory/droid"` on Linux if you installed it there. JSON requires doubled backslashes in Windows paths.
3. Put each argument in its own string. Include `{prompt}` exactly once across the arguments. Sinus supplies its value and invokes the executable directly. Shell quoting, pipes, environment-variable expansion and `.cmd` or `.ps1` launchers are unsupported.
4. Restart Sinus, select the configured name and choose a project folder. Each live send uses that CLI's account and permissions. Keep credentials in the CLI's own sign-in or credential settings.

```json
[
  {
    "name": "Droid",
    "executable": "C:\\Example\\Factory\\droid.exe",
    "args": ["exec", "--output-format", "text", "{prompt}"]
  }
]
```

Use 1–32 ASCII letters, digits, spaces, hyphens or underscores for each name, with no leading or trailing spaces. Names are case-insensitive for duplicates and reserved names. Built-in agent names, Ollama, Aorta, Artery, You and All agents are reserved.

If you registered a custom CLI as **Aorta** before upgrading, Sinus displays it as **Aorta custom** and moves its saved conversations to that name. The separate **Aorta** tab opens the interactive Blood CLI. After checking the migration notice, change only the old registration’s name to `Aorta custom` in `harnesses.json` and restart. Keep the original executable and arguments. If two entries compete for the same name or a saved command changes, Sinus keeps the old chat offline. Resolve the duplicate or restore the original command before retrying.

Keep `harnesses.json` in a regular UTF-8 file up to 1 MiB. The Agents panel reports unreadable files, invalid JSON and the number of skipped entries. Valid entries in a well-formed array still load. Check names, executable paths and the prompt placeholder if an adapter is missing.

A manual harness receives plain text and uses its own permissions. Sinus provides no native resume, model picker or interactive approval controls for these entries.

If a send fails before startup, check that the executable still exists, points to a regular file, and can run in the selected project. Remove images, model or effort overrides, and NUL characters from custom requests. Sinus also checks the final command after adding conversation history and project context. On Windows the quoted command, argument separators and terminator must fit 32,767 UTF-16 code units. On Linux Sinus limits the executable and argument strings, including their terminators, to 128 KiB in total. Shorten the prompt or attached context, or start a fresh conversation if the replay is too large.

## Documented argument examples

These templates match the vendors' command references. Check the flags against the help for your installed version and verify that you have a directly runnable executable for your OS. Live provider replies in Sinus have not been tested for these examples.

| CLI | `args` | Behavior and reference |
| --- | --- | --- |
| Droid | `["exec", "--output-format", "text", "{prompt}"]` | Runs once with read-only access by default. [Droid Exec](https://docs.factory.com/droid-exec/overview) |
| Pi | `["--no-session", "--tools", "read,grep,find,ls", "--print", "{prompt}"]` | Prints the final answer, uses an in-memory session and selects file inspection tools. [Pi command line](https://docs.earendil.com/pi/latest/cli) |
| Gemini CLI | `["--output-format", "text", "-p", "{prompt}"]` | Requests a headless text reply from an existing Gemini CLI installation. [Gemini CLI reference](https://geminicli.com/docs/cli/cli-reference/) |
| Kimi Code | Instructions only | The current CLI rejects combining `--plan` and `-p`, and print mode uses automatic permissions. For reviewed plans, use Kimi's interactive UI. Only create a custom registration if you explicitly want Kimi's documented noninteractive permission behavior. [Kimi command reference](https://www.kimi.com/code/docs/en/kimi-code-cli/reference/kimi-command) |

## Additional CLI candidates

Sinus's manual adapter sends one prompt as an argument and reads stdout as the reply. The following commands describe upstream interfaces. A documented interface or a local help check establishes neither a provider login nor a successful Sinus conversation.

| Candidate | One-shot interface | Fit for a manual adapter |
| --- | --- | --- |
| Google Antigravity CLI | `agy --mode plan --output-format text -p <prompt>` | Text print mode. Windows `agy.exe` 1.6.4 was present and its help advertised the relevant options. [Google headless mode](https://antigravity.google/docs/cli/headless/) |
| Hermes Agent | `hermes --oneshot <prompt>` | One-shot mode prints only the final response. [Nous Research CLI reference](https://hermes-agent.nousresearch.com/docs/reference/cli-commands) |
| oh-my-pi | `omp -p -- <prompt>` | Print mode accepts a positional prompt and exits. [CLI reference](https://github.com/can1357/oh-my-pi/blob/main/docs/cli-reference.md) |
| Kilo Code | `kilo run <prompt>` | Noninteractive run. Permission requests can fail without approval. Check stdout for tool progress before treating it as just the final answer. [Kilo CLI reference](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-docs/pages/code-with-ai/platforms/cli.md) |
| Meta Muse Code | `muse exec <prompt>` | The exec command runs one task and writes output to stdout. Use the coding CLI named Muse Code. [Meta headless and CI guide](https://dev.meta.ai/docs/muse-code/extending) |
| DeepSeek Harness | `dsh --profile headless <prompt>` | The headless profile prints final text to stdout and puts reasoning output on stderr. [Headless profile](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/bundle/headless/README.md) |
| fx coding agent | `fx ask <prompt>` | Argument input and plain output are documented. Confirm the installed `fx` is the coding agent. [fx ask](https://fx.sh/docs/using-fx/fx-ask) |
| OpenClaw | `openclaw agent --agent <configured-agent> --message <prompt>` | Conditional. This routes through an OpenClaw agent and session. Check isolation before reusing a registration across threads. Omit delivery flags for local replies. [Agent command](https://docs.openclaw.ai/cli/agent) |
| Cline | `cline <prompt>` with redirected output | Runs headlessly. Plain output can include model thinking. A dedicated adapter could extract the final `run_result.text` from JSON events. [Cline orchestration guide](https://docs.cline.bot/cli/samples/model-orchestration) |
| Agent Zero | `a0` connects to a running Agent Zero instance | The documented connector opens an interactive UI. A direct one-shot prompt and final-stdout interface was not established. [Connector guide](https://www.agent-zero.ai/p/docs/a0-cli-connector/) |
| A0 Lite | `a0lite <command> [args]` dispatches a registered command | The bare executable starts an interactive session. A one-shot command for arbitrary natural-language prompts with final-only stdout was not established. The package directs Windows users to WSL. [Command dispatch](https://github.com/agent0ai/a0lite/blob/main/a0lite/core/kernel.py) · [Installation](https://pypi.org/project/a0lite/) |

On the Windows QA PATH, Antigravity was the only one of these eleven found. The isolated Ubuntu QA PATH contained none. Neither host exposed Droid, Gemini CLI or Kimi Code on PATH. These checks did not install packages, authenticate, or send prompts. A different machine may have additional native executables, or a script shim with the same name.

Offline Windows version checks also identified Codex CLI 0.177.3, Claude Code 2.1.346, Grok 2.0.25 and the bundled Aorta 0.3.0 doctor. Local help confirmed Codex's JSON, sandbox and resume options, Claude's print, permission and session options, and Grok's single-prompt, reasoning and subagent options. The unrelated `agent.exe` alias reported Grok, so it does not establish Cursor availability. Live login, fresh chat, resume, model choice, exit behavior and provider permissions still require independent service checks. Aorta 0.3.0 publishes Windows x64 binaries. [Aorta 0.3.0 release assets](https://github.com/CoreyRo/Aorta/releases/tag/v0.3.0)
