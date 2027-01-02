# Sinus and Serum IDE user guide

Sinus runs coding agents through command-line tools installed on Windows or Linux. Serum IDE opens the same project for editing, review and local tests. You can use the editor with a project folder even if you have no agent account.

[First conversation](#first-conversation) · [Threads](#manage-conversations) · [Context](#add-context-to-each-message) · [Side panel](#use-the-side-panel) · [Scheduled](#schedule-a-prompt) · [Space](#work-in-space) · [Agents and models](#agents-and-models) · [Projects and worktrees](#projects-and-worktrees) · [GitHub](#github) · [Source Control](#review-and-commit-local-changes) · [Serum IDE](#serum-ide) · [Terminal](#open-a-terminal) · [Check and Test](#check-and-test) · [Debug](#debug) · [Marketplace](#browse-open-vsx) · [Preferences](#preferences) · [Keyboard shortcuts](#keyboard-shortcuts) · [Agent guide](#agent-guide-and-local-events) · [Troubleshooting](#troubleshooting)

## Install or upgrade

Start with the [installation guide](../README.md#install-sinus) or [upgrade from Pulse or Sinus](upgrades.md). Windows requires the [Microsoft Visual C++ v14 Redistributable (x64)](https://aka.ms/vc14/vc_redist.x64.exe) before installation. In the Sinus setup wizard, select **Create a Start menu shortcut** to launch from Start. On Debian or Ubuntu, install the `.deb` package to add Sinus to the applications menu.

## Menus

The top bar groups actions under **File**, **Edit**, **View** and **Help**. Use **File → New conversation** to start a thread and **File → Save** to save the active Serum file. Open **Edit → Preferences** for settings. **View** contains GitHub, Toolchains, Window, sidebar controls and Serum IDE. Choose **Help → User guide** for help. Use the top-left sidebar toggle to show or hide conversations. The back and forward arrows move through your navigation history. Icon actions have tooltips to identify them. Press **Alt+F**, **Alt+E**, **Alt+V** or **Alt+H** to open the corresponding menu.

## License and first launch

On the first interactive launch, choose **Continue** to open Sinus or **Exit** to close it. The notice introduces the [GNU AGPLv3](../LICENSE) and adds no terms. Use **Help → License and source** to review the license and locate the source for your version. See [trademarks](../TRADEMARKS.md) for guidance on using the Sinus and Serum IDE names and logos.

Choosing **Continue** records `sinus-agpl-3.0-v1` locally in `agreement.txt` in your [profile](#privacy-and-local-files). To see the notice again, close Sinus and remove only that file. Agent help and log commands skip the notice.

## Check for updates

Choose **Help → Check for updates** to compare your version with the public stable releases of [CoreyRo/Sinus](https://github.com/CoreyRo/Sinus/releases). The check is unauthenticated and runs only when requested. Choose **Open releases** to open the official GitHub Releases page in your browser. Sinus does not install updates automatically. Follow the [upgrade guide](upgrades.md) to install the version you choose.

## First conversation

1. On Windows, launch `Sinus.exe`. On Linux, open **Sinus** from the applications menu or run `~/.local/bin/sinus` after installation. Leave **Project folder** empty to try demo mode. Select an agent, type a question and press **Enter**. A **Demo** label identifies scripted replies.
2. For a live conversation, install a supported CLI and sign in from a terminal under the same account you use for Sinus. Restart Sinus after installation. [Account setup](accounts.md)
3. Enter a full local path such as `C:\src\my-app` on Windows or `/home/alex/src/my-app` on Linux in **Project folder**. Choose **Local** to work in that folder or **Worktrees** for separate Git checkouts. Use a project you trust.
4. Open **Agents**, add a detected CLI and return to chat. Select that agent's tab. Check the target and the **Local** or **Worktrees** label beside the composer before sending.
5. Try `Which file starts this application? Show me the path and explain how to run it.` Press **Enter** or select the send arrow. If Send is disabled in main, Serum or side chat, enter a nonblank draft, check the recipient and wait for the current turn to finish. Sinus displays completed replies with the latest turn first.

Choose **Help → User guide** or press **F1** to open the **Help center** from anywhere. Type a topic or shortcut such as `Ctrl+S`, or choose a category. **Clear** returns to the full list. **Blood docs** opens the language website. Press **Esc** to return to your workspace.

The folder and execution mode become fixed after the first successful live reply. Start a new conversation to change either. You can still change participants, models and thread instructions.

## Dictate a prompt

Select the microphone beside the send arrow in the main chat. Choose **Record locally** to keep audio on your computer. Speak into your default microphone. Sinus appends the transcript to the draft in the original conversation. Review and edit the text, then press **Enter** or select the send arrow when ready.

Choose **Cancel** before recording to close the choices. Choose **Cancel dictation** to stop the local recording, transcription or upload process. Audio already sent to a provider cannot be recalled and may still incur charges.

- **Windows, local.** Speak one phrase and pause. Check microphone permissions and the installed Windows speech recognizer if no text appears.
- **Linux, local.** Install `arecord` from `alsa-utils` and `whisper-cli` from whisper.cpp on your PATH. Set `SINUS_WHISPER_MODEL` to the absolute path of a local whisper.cpp model file and restart Sinus. Speak for up to six seconds.
- **Optional cloud dictation.** Install system `curl` and, on Linux, `arecord`. Set the matching environment variable before launching Sinus. Select that agent and click the microphone. Choosing a cloud button uploads six seconds of audio to the named service for transcription. Each upload can cost extra, even with a CLI subscription. You can choose **Record locally** for any agent.

  | Agent | Upload button | API key | Transcription service |
  | --- | --- | --- | --- |
  | Codex | **Use OpenAI** | `OPENAI_API_KEY` | [OpenAI](https://developers.openai.com/api/docs/guides/speech-to-text) |
  | Grok | **Use Grok** | `XAI_API_KEY` | [Grok](https://docs.grok.com/developers/model-capabilities/audio/speech-to-text) |
  | OpenCode | **Use OpenCode** | `OPENCODE_API_KEY` | [OpenCode Console](https://opencode.ai/docs/console/api/inference) |

  If the button is missing, restart Sinus from the environment containing the key. An access error calls for checking the key and the transcription permissions. For a usage limit, check API credits and quota. Uploads time out after 60 seconds and responses are limited to 256 KiB. A failed upload leaves the draft intact.
- **Claude Code.** Use local dictation in Sinus. For Anthropic transcription, start an interactive Claude Code session in the terminal with an eligible Claude.ai subscription, run `/voice`, then hold **Space** while speaking and release to insert text in the CLI prompt. [Claude Code voice dictation](https://code.claude.com/docs/en/voice-dictation)

## Manage conversations

Choose **Threads**, **Context**, **Scheduled** or **Space** in the Sinus sidebar. The tabs across the top switch between these tools, **Active** and **Custom view**. Choose **Close workspace** to return to chat.

- **Threads** searches conversation titles, project paths and messages. Select the star to pin a conversation. Use **Mark as needing your reply** to put an idle thread in **Waiting on you**. Clear the mark after replying. Pinned conversations appear in their own group. Choose a **#number** beside a thread to open a linked GitHub pull request in your browser.
- Open **Thread actions (…)** beside a thread. Choose **Rename**, edit the title and select **Save**. **Fork** opens a copy of the conversation and its settings with fresh agent sessions. The original keeps its unsent draft, running jobs and existing worktrees. Choose **Parent** to open the original if it still exists.
- Choose **Archive** to move a conversation to **Archived**, including a pinned one. Finish running turns and cancel scheduled and paused prompts first. Choose **Restore** to put it back.
- **Active** shows queued and working agents across threads, elapsed time and up to eight recent completions or failures. Select a run to open its conversation.
- **Custom view** lets you combine **Status**, **Project**, **Agent** and a text search. Choose **New view**, enter a unique name, set your filters and choose **Save view**. Select a saved view to reuse it. Choose **Save changes** after editing the filters.

### Add context to each message

Open **Context** from the conversation you want to change. Enter **Thread instructions** and select **Browse project files**. Filter the folder by name or sort by **Modified**. Select a readable text file up to 64 KiB, check the preview and choose **Pin this file**. Choose **Unpin** beside a path to remove it. For a known file, paste its absolute path and choose **Pin by path**. To browse one separate local folder outside the project, paste its absolute path and choose **Allow folder access**. Choose a folder outside the project’s parent chain. Sinus blocks links and sensitive paths. **Revoke folder access**, switching threads or restarting ends that permission.

Sinus sends up to 2 KiB of instructions and the first 2 KiB of each of up to four pinned files with each request. Sinus reads the pinned files from disk at send time. In Worktrees mode, the preview shows the main checkout. Each agent receives its own saved worktree copy for project pins. All agents share the approved linked copy. Check replies for skipped or shortened excerpts. Unsaved Serum edits stay in the editor. Sinus skips missing files, hidden paths and many common credential filenames. Changing projects clears the pins. Review excerpts for secrets before sending, especially with **All agents** and [scheduled prompts](#schedule-a-prompt).

### Maintain a Command Center dashboard

Choose **View → Command Center** or select the Command Center icon. Choose **Global** for a dashboard available across projects, or **Project** to work with the active project’s dashboards. Choose **Workspaces** to switch dashboards. To create one, choose **Workspaces → New workspace**, enter a name and select a template. **Development** starts with a Kanban board, Needs Attention card, usage meter and burndown.

Choose **Add widget** in the dashboard toolbar and select a widget type. For an existing widget, choose **Edit workspace**, then **Edit** on the widget. Set its title, **Data source** or **Computed formula** and choose **Save**. Use **Expand Command Center** for a full-width view or **Dock Command Center** to return it beside your work.

In edit mode, drag **Move** or **Size** to snap a widget to the grid. Use **Undo** or **Redo** to revisit a layout edit and **Lock layout** when the arrangement is ready. When an agent sends a proposal, select the affected workspace, open **Review proposed changes → Preview layout**, inspect the widgets and choose **Apply layout** or **Cancel**. Use **Decline** under **Permissions** to dismiss the proposal. Applying a proposed layout revokes the previous widget grants.

The Development template leaves its widgets open for agent updates. To follow Sinus’s own activity, use **Agent operations** or bind a widget to a source. The `tasks` source fills the board from observed work, `burndown` records changes in the remaining assignment count, and `provider-usage` reports observed input and output tokens. A provider can omit usage. In that case the display reports the missing observation. The dock picks up updates while Sinus is running.

**Follow a Studio run.** Choose **Add widget → Kanban**, then **Edit workspace → Edit** on the new board. Set **Data source** to `harness-runs` and choose **Save**. Start a reviewed graph in Studio in the same scope. Check the run ID, status and step count. Use `harness-blocked`, `harness-approvals` or `harness-failures` on a separate board to isolate one outcome. For a CLI or bundled MCP server, [configure a standalone reporting profile](standalone-reporting.md) and start the runner with `--report-to PROFILE`. With `lease: true`, **Stale** means reporting stopped before Sinus acknowledged the final status. Check the operation before retrying.

To try a layout, open **Templates**, paste the [sample usage layout](../examples/command-center/usage-layout.json) under **Layout JSON** and choose **Preview import**. Verify the destination and select **Apply layout** or **Cancel**. It displays 72% used and calculates 28% remaining. **Export current** includes the displayed widget data, so inspect card contents before sharing a layout. The exchange format carries widget definitions and values. Permissions, pending proposals, rules and revision history stay with the originating workspace. [Layout JSON Schema](command-center-layout.schema.json)

**Try an alert.** On the imported usage layout, open **Rules → Add alert rule**. Set **Rule ID** to `quota-warning`, enter `used >= 70` in **Condition** and `Review quota` in **Alert message**. Set the rule to **Enabled** and choose **Save**. The example meter `used` has a value of 72, so the message appears above the widgets. Use the widget ID in the condition. Missing telemetry can make a reading unavailable.

**Reuse a layout.** In **Global → Templates**, enter a **Template ID** and choose **Save to Global**. Switch to **Project** and save changes under the same ID with **Save to Project**. Preview inherited changes with **Preview layout**. **Remove Project override** restores the parent version. Under **Workspace history**, choose **Short**, **Standard** or **Extended** to set revision, audit and chart limits. Save any evidence you need before reducing retention.

**Install a widget package.** Select the dashboard first. Open **View → Marketplace → Widgets** and confirm the destination. Under **Local package**, enter an absolute file path or paste package JSON and choose **Review package**. You can also enter a directory, choose **Browse folder** and select a file. Review the version, renderer and permissions before choosing **Install** or **Update**. To uninstall, choose **Installed on this dashboard → Remove… → Confirm removal**. [Package example](widget-packages.md) · [Typed visualization guide](custom-widgets.md)

Under **Permissions**, choose **Grant write access** beside the widget the agent should maintain. Pass the displayed token to the authorized tool process through `SINUS_CENTER_TOKEN` and choose **Hide token**. **Revoke write access** ends the grant. Use the [agent guide](command-center.md) for CLI and MCP setup, the Development standing instruction and working request examples.

**Try a read-only check.** From the installation folder run `./Sinus.exe dashboard inspect development` on Windows or `./sinus dashboard inspect development` on Linux. For Project, add `--project` followed by the absolute project folder to each command. Check `ok`, `data.id` and `revision`. Run `./sinus --command-center help batch.apply` to inspect batch arguments. On Windows substitute `./Sinus.exe`. The [Release watch walkthrough](command-center.md#create-release-watch-with-an-agent) shows how to propose a dashboard, approve it and verify a two-widget update.

**Review a project edit.** Select **Project** and open the Code review widget. Choose **Review proposed edit** and inspect the file paths, old contents and replacements. Choose **Apply edit** for one file, **Apply all files** for a reviewed set, or **Reject**. If a file changed during review, request a fresh proposal. [Review workflow](command-center.md#review-a-proposed-file-edit)

### Use the side panel

In chat, choose **Agents and side tabs** to see agent activity beside the conversation. Choose **New side tab** (+) to open a tool. Hide the panel to see the thread sidebar again. Use the arrows to reach other tabs, **Maximize panel** to fill the workspace, **Restore panel width** to return to chat alongside it or **Hide side panel** to keep the tabs out of view.

| Tool | What it opens |
| --- | --- |
| **Side chat** | Select **Switch thread** for another conversation or **New side chat** for a separate history with the main thread’s project and agent choices. Check the destination above the side composer before sending. Local chats can edit the same files. Worktrees mode assigns a fresh worktree ID to a new chat. |
| **Terminal** | The project shell shared with Serum. See [Open a terminal](#open-a-terminal) for shell options and interactive applications. |
| **Page** | The [Space library](#work-in-space). Open or create a page there. |
| **Files** | Search project paths and select a result to open it in Serum. **Refresh project files** picks up new files. Each scan covers up to 128 folders and 2,000 files and skips `node_modules`, `target` and `.venv`. Narrow the query to see matches beyond the first 80. |

The new tab search box checks project paths on this device and shows up to five matches. A miss stays local. Typing or pressing Enter keeps the query in Sinus. To visit a full HTTP or HTTPS address from New tab or Files, choose **Open in browser**. Your system browser receives the address you entered.

### Schedule a prompt

1. Select a conversation with a full project path and one enabled, installed agent. Check its model, effort and worktree settings. Scheduled sends use that agent’s permissions and can incur provider charges. Use **Subagents** to start or retry delegated assignments. Scheduling requires a separate conversation.
2. Open **Scheduled** and enter a prompt of up to 24,000 bytes. Choose the agent in the conversation. Omit a leading `@` and avoid a lone `-`. Set **Send after (minutes)** to a whole number from 1 to 525,600.
3. For one send, leave **Repeat every (minutes, optional)** blank and keep **Total sends including the first** at 1. For repeats, enter an interval of 1 to 525,600 whole minutes and 2 to 100 total sends. For example, a delay of 5, an interval of 30 and a total of 3 sends the first prompt after five minutes and two more half an hour apart. Optionally specify one line up to 160 bytes under **Stop when a successful reply exactly matches (optional)**. Ask the agent to return that line alone. Sinus trims surrounding whitespace and stops future repeats on a successful exact match. **Check pending** means the reply differed.
4. Choose **Review schedule**. Check the conversation, agent, model, effort, project, worktree, first due time, interval, count, reply check and prompt. Choose **Edit** to revise it or **Confirm schedule** to save it. The delay starts when you request the preview.
5. Keep Sinus open. Each send uses the current thread instructions and pinned file excerpts. Sinus measures each interval from the time it queues a send and skips missed intervals. Choose **Pause** to hold the schedule or **Cancel schedule** to end it. A queued request can still finish.

**On every restart, Sinus pauses all restored pending schedules, even future ones.** Check the sent count. **Approve and send now** sends one prompt immediately and continues any remaining repeats from that time. To keep a future delivery time, cancel the paused entry and schedule the remaining sends again with the desired delay.

Sinus also pauses a prompt if the conversation is busy, the agent is unavailable or the destination changed. It checks the thread, enabled agent, project, worktree, model, effort and custom adapter before dispatch. Restore the original settings to make **Approve and send now** available or cancel and schedule again. If Sinus cannot save history, restore write access before retrying.

If you see **Failed to queue**, check the conversation and agent settings before making a new schedule. **Sent** means Sinus queued the request. Open the conversation to check the result. If you see **Dispatch interrupted**, check the conversation and the agent’s own session before retrying to avoid a duplicate. **Dismiss** removes the status entry. Confirm that a cancellation was saved before closing Sinus. A failed save can leave the schedule in the history file.

### Work in Space

Open **Space** and choose **+ Create**. Pick a type, enter a title and choose **Create**. Open the item, select **Edit** and choose **Save edits** when ready. Use **Create item** inside a Space to group related documents. Search by title, filter by type, switch between **List** and **Grid** or change the **Updated** sort order. Star items to move them to the top of **Suggested**.

| Item | What you can edit |
| --- | --- |
| **Space** | A description and a collection of items |
| **Page** | Markdown text with a preview of headings and lists |
| **Slides** | Text and an optional project PNG per slide. Choose **Add slide** and use **Previous** and **Next** to navigate. |
| **Sheet** | Comma-separated text with a table preview. Quote fields containing commas. |
| **Image** | A project-relative PNG path, such as `docs/diagram.png` |
| **Site** | Site source displayed as text |
| **Meeting** | Typed meeting notes |

Sinus saves these items and comments locally in [conversation history](#privacy-and-local-files). Images refer to files in the project. Keep the referenced PNG available and choose **Reload image** after changing it. Previews support PNGs up to 16 MiB and 8,388,608 pixels.

### Review an area

1. Open an item or slide. Use **+** beside a text line to mark it. Sheets support whole-sheet comments. On a PNG, drag a rectangle or click two opposite corners. Choose **Clear area** before posting to comment on the whole page or slide.
2. Type a comment and choose **Post Comment**. Select the thread in **Comments** to read replies. Use **Post Reply**, **Resolve** or **Reopen**. Choose **New comment** to start a separate discussion.
3. To ask an agent for help, open the discussion, select **Choose agent**, pick an enabled agent and choose **Open in composer**. Sinus places the review request before your existing draft and selects that agent in the current conversation.
4. Check the destination project and draft before sending. The request includes the document or current slide text, any image path, the area coordinates and comments. **Open in composer** references images by path. For Codex, open the image’s project in the destination thread. Choose **Attach selection only** for a crop of the marked rectangle or **Attach entire PNG** to include pixels outside it. Review the comments and draft for other context before sending.

## Agents and models

### Choose who receives a message

- Select an agent tab to see its conversation and send a follow-up. A leading mention such as `@Claude Explain the startup sequence` also selects that enabled agent. The selection carries over to the next message.
- **All agents** sends one copy to each enabled participant. Up to seven agents can participate in a thread and up to three run at once. Each provider can charge for its own request. Check that every selected CLI is available before broadcasting.
- Each agent has its own conversation context. To ask one agent to critique another's answer, include the relevant passage in your follow-up. Switching tabs alone gives the second agent no copy of the first agent's answer.
- While replies are pending, you can switch conversations. In the sidebar, a hollow circle marks a pending conversation and a solid dot marks unread replies. Wait for the current turn to finish before sending again in that thread. To delete a conversation, select the trash icon and confirm if prompted.

### Chat with Aorta

Use a trusted Blood project with Aorta 0.3.2 on Windows x64 or a trusted native Aorta build on Linux x64. Sinus inherits your existing Aorta provider settings. A live request can send code and compiler output to the provider and incur charges.

1. Enter the full path to a folder containing `package.blood` or `workspace.blood` and choose **Local**. Start a new conversation if the existing one uses **Worktrees**.
2. Choose **Agents → Aorta** to show the dedicated tab. Select **Aorta** to open its panel. Review the project path shown in the panel before starting.
3. **Start chat** runs `aorta chat` in the integrated terminal. At the chat prompt, type one line in **Message Aorta** and press **Enter**. Sinus waits for your input before sending a request.
4. When Aorta asks to change a file, review the proposed edit. Choose **Apply edit** to approve that edit or **Decline edit** to reject it. Each new proposal requires a separate decision. If you are reading earlier output, select **Later** until the latest prompt is visible. The message field appears at a chat prompt and the two decision buttons appear at an edit prompt.
5. Enter `/exit` at the chat prompt or choose **Stop chat** to finish. Changing conversations or projects ends the session. Choose **Start chat** again to start a new session.

Aorta works in the local checkout and takes input directly in the terminal. Sinus excludes it from **All agents**, **Scheduled** and **Worktrees**. Toggle **Agents → Aorta** again to hide the tab. [Installation checks](harnesses.md#use-the-aorta-tab) · [Official Aorta guide](https://github.com/CoreyRo/Aorta#readme)

A migrated installation can still supply `aorta.exe` from the former Artery folder. If a previous custom adapter named `Aorta` appears as **Aorta custom**, change only its name in `harnesses.json` to `Aorta custom` and restart. Check duplicate names and restore the original command if the adapter appears offline.

### Choose a provider, model and effort

Use **Agents** to add or remove participants. Sinus checks for an executable when it starts. Open **View → Toolchains** to check executable detection and installation guidance. Verify sign-in, quota and access in the relevant CLI. Sinus supports Codex, Claude Code, Grok, Cursor, GitHub Copilot, Devin, OpenCode and Pi. For another trusted executable, follow the [custom adapter guide](harnesses.md) and restart Sinus.

Open the model control beside the composer for Codex, Claude, Grok, Pi or OpenCode. Search the list or enter an exact model ID. Picking a model activates its agent. Use the adjacent effort control to choose a supported reasoning level. **CLI default** leaves that option to the CLI. Sinus remembers these choices per agent in each conversation, including for **All agents**.

Codex reads its local cache. Claude offers aliases. Use **Models** to refresh Grok, Pi or OpenCode from the installed CLI. For a local server, configure the provider in Pi or OpenCode first. **Unfiltered** groups configured model IDs by words in their names. Account permissions still apply. If a refresh fails, Sinus keeps the last known list. Retry **Refresh** or reopen the tab. A successful refresh replaces that agent’s list and preserves saved thread choices. Verify a saved ID and its supported effort levels in the CLI.

### Build and run a portable harness

Open **View → Harness Studio**. In **Files**, import `docs/harness-studio/examples/starter.harness.json` from a source checkout. Change its prompt, choose **Validate** and try **Simulate** with a short note. Inspect the step trace and simulated output. Simulation uses fixtures and makes no model or tool requests. [Offline approval walkthrough](harness-studio/guide.md#run-the-examples-offline)

**Run** uses the local host's policy and can read real data, execute programs or incur charges. Before using it, review the graph, the exact input and the programs it may call. In the [local Markdown walkthrough](harness-studio/guide.md#try-a-local-markdown-lookup), a single approved query searches one file without requiring a model account. Open **Run**, enter the input, choose **Run graph**, and inspect the run trace and output. A simulation approval applies only to that simulation.

Try [a portable formatter](harness-studio/guide.md#build-a-portable-text-tool) with the release heading example. Select the tool node, choose **Edit tool** and enter `release` in **Sample input**. The preview shows `Release notes for RELEASE`. The graph carries the template. To run it or expose it as the independent MCP tool `node.headline`, the host must grant `tool.title` and approve the exact text.

For multiple roles, [open the orchestration example](harness-studio/guide.md#coordinate-multiple-roles). Select the orchestration node, expand **Agent roles** and check each model requirement. Under **Steps**, set **Wait for these steps** and select the **Final result**. Before running, review the repetition and retry budgets. **Run trace** shows the steps that actually ran.

To [reuse a reviewed graph in chat](harness-studio/guide.md#reuse-a-graph-in-chat), choose **Files → Reusable agent**, enter a name and select **Register current graph**. In **Agents**, select that saved name. Draft edits leave the saved snapshot intact. Before registering a proposed version, [compare both graphs](harness-studio/guide.md#review-a-proposed-change) and check the local policy against the exported bytes.

Choose **Files → Export** to save editable JSON. Under **Runnable bundle**, enter a new absolute directory and choose **Export bundle** to include the native runner. Each recipient configures their own tool bindings and policy. [Bundle contents](harness-studio/guide.md#export-a-standalone-bundle) · [MCP client setup](harness-studio/guide.md#connect-an-mcp-client) · [Tool bindings](harness-studio/guide.md#bind-a-tool)

From `docs/harness-studio/examples`, configure the [formatter policy](harness-studio/guide.md#authorize-one-exact-input) and run `sinus-harness run template.harness.json --input release --progress-stdio`. Inspect each step event and read the final JSON result. To share status and step counts with an agent, [set up a Studio runs board](#maintain-a-command-center-dashboard). For checkpoint recovery and the private scratchpad, [resume a local run](harness-studio/guide.md#resume-a-local-run).

**Resume a legacy session.** A pre-ledger session has loose `state-N.json` records. Stop all older runners, protect the folder and review any external actions. Use the original graph bytes and policy. The one-time command `sinus-harness session-resume GRAPH --session-dir DIR --import-v1` can start the next authorized operation immediately. For an existing `checkpoints.bin`, use ordinary `session-resume`. Keep the original records private. If dispatch is uncertain, check the destination before taking further action. [Migration and interrupted calls](harness-studio/guide.md#import-an-earlier-session)

### Chat with a local model

Install Ollama and system `curl`. Start Ollama on `127.0.0.1:11434`, then open **View → Models → Installed**. Select **New chat** beside a model to start a conversation with only Ollama. It uses the local chat API. Model searches and downloads use the network.

To install a model, choose one of these routes. Check the license and available disk space before confirming.

- **Ollama.** Enter a name with an explicit tag such as `llama3.2:1b`, choose **Pull tag**, then **Confirm pull or update**. For an existing tag, compare the installed ID before confirming. If the inventory changes, refresh **Installed** and review the tag again. The download size is unknown.
- **Hugging Face.** Enter a model name and choose **Search GGUF**. Select **View files** for a repository, then **Review** beside a compatible GGUF file. Check the revision and size, then choose **Download and install**. Sinus checks the file’s size and SHA-256 before importing it into Ollama. This requires `certutil` on Windows or `sha256sum` on Linux. Use **Review pinned model card** to check the license. Allow the displayed size for staging and roughly the same space again for Ollama. Sinus checks staging space before downloading. It stops if it cannot measure free space or the generated tag already exists.

Choose **Cancel transfer** to stop a download or import request. Refresh **Installed** to see what Ollama completed. Ollama may retain cached layers. To remove a local model, choose **Remove** beside its tag, check the installed ID and choose **Confirm removal**. Other tags can still use the same layers.

For restricted repositories, obtain access on Hugging Face first. Sinus checks `HF_TOKEN`, then its saved credential, then the `hf` CLI token file. To save a credential, copy an `hf_` token and choose **Paste & save token**. Only this action reads the clipboard for a token. Windows uses PowerShell and Credential Manager. Linux needs `secret-tool` with an unlocked Secret Service keyring and either `wl-paste` (Wayland) or `xclip` (X11). **Remove** clears only the Sinus keyring entry.

### Check usage and limits

Open **View → Usage**. Choose **Refresh limits** for a manual check through the signed-in Codex CLI. Claude usage windows appear when its CLI emits limits during live chat. Check the age and reset time of each report.

Thread totals cover live replies with reported counts. Cached input and reasoning output are already included. A failed turn may still incur charges. Claude reports cumulative session totals, so use the latest report for each session, even after a model change. Missing reports and ambiguous replays can leave totals unknown. Treat USD costs as estimates.

When a provider omits a response ID, Sinus records a local attempt ID with new per-reply usage. Copies of that reply count once, including after a restart. A fresh retry counts separately even if the numbers match. Older replies without either ID remain separate because Sinus cannot verify that they are copies. Check your provider’s billing history to confirm charges.

**Token totals and account limits are separate.** After switching accounts, refresh Codex or wait for a new Claude report. A reset time marks the end of a reported window. Check the signed-in provider to confirm the new allowance or a missing window.

| Agent | Where to check when Sinus has no current account window |
|---|---|
| Grok | Open Grok usage for the signed-in plan. For API-key charges use xAI API billing. |
| Cursor | Open Cursor usage and spending limits for the selected account. |
| Copilot | Open GitHub usage and budgets. For an organization plan, ask its billing manager. |
| Devin | Check the plans and billing page of the workspace used by your CLI. |
| Aorta | Check the provider selected in the Aorta terminal and open that provider’s usage page. |
| Pi and OpenCode | Use the provider before the first slash in the chosen ID. For `openrouter/vendor/model` use OpenRouter activity and credits. For `opencode` or `opencode-go` use the OpenCode console. For defaults and custom endpoints check the CLI configuration first. |

Provider links open in your browser. Confirm the signed-in account and plan before changing billing settings.

### Add instructions to a thread

Open **Extensions → Installed → Skills** and select **Use skill**. **File tree** maps relevant paths, **Decisions** examines assumptions, **Risk review** looks for failure cases and **Setup help** walks through setup one step at a time. The selected name replaces the Extensions label in chat. Open it again and choose **Remove from thread** to stop adding that instruction to future prompts.

For a Blood project, select **Set up Blood**. Sinus checks the compiler and bundled guide. On x86-64 Windows and Linux, it can download Blood 0.0.30 for your platform with `curl`, verify the archive digest and extract it with `tar` into the [Sinus data folder](#privacy-and-local-files). **Blood enabled** toggles guidance off for this thread. **Enable Blood** adds it to another. Sinus supplies the compiler and skill paths in agent requests. Native Windows builds also need LLVM, Visual Studio C++ Build Tools and a Windows SDK.

## Projects and worktrees

| Mode | Where agents run | What to check before sending |
| --- | --- | --- |
| **Local** | Every participant uses the folder you entered. | Save the files agents should see. Concurrent tools share the same files. |
| **Worktrees** | Git creates a sibling checkout for each agent on first use, starting at the repository's current `HEAD`. | Commit the changes each participant needs. Unsaved edits and uncommitted files in the original checkout stay there. |

**Serum and its terminal use the original project folder.** To review a worktree, run `git worktree list` in the project terminal. Find the branch named `pulse/<thread-uuid>/<agent>`. Inspect its folder directly or use that path as the project in a new conversation. Keep the branch and checkout until you finish reviewing the work. Thread deletion leaves both in place. Use the review controls below to integrate committed changes.

### Assign and review child tasks

Open **Agents and side tabs → Subagents → Assign a child task**. Pick an enabled, installed agent. Enter **Task scope** and **Success criteria** (23,500 bytes combined). Choose **Requires** for prerequisites in this parent, then **Assign task**. Ready assignments start immediately. In **Local**, parent and child share the same files. In **Worktrees**, the child has its own checkout. For a blocked task, choose **Start assignment** after the parent approves every prerequisite. Enable **Start on final approval** before assigning to launch the first run automatically when the last approval arrives. Retries and interrupted runs require manual action.

Check the **Child report** and files against the success criteria. Under **Parent check result**, choose **Passed**, **Failed** or **Not applicable** and enter evidence up to 4,000 bytes. Choose **Approve run** for a passing or inapplicable check, or **Return findings** and use **Retry this child** for a revision. Each run needs its own review.

### Check for overlapping changes

In a Worktrees conversation, select **Check worktrees** to compare registered Sinus agent checkouts, including checkouts from other threads in this project. Sinus also checks before a CLI starts, periodically while the visible thread is working, and when a CLI finishes. At launch, Sinus also flags explicitly pinned project files that a peer already changed. An overlap means two checkouts changed the same path. Their edits may still merge cleanly.

Choose the filename to open the project copy in Serum. When the file exists only in an agent checkout, Serum can open that copy. Existing drafts take priority when switching between checkouts. **Next** cycles through the reported files and their owners.

A local tool such as Aorta can run `Sinus --worktree-conflicts <absolute-project-folder>`. Standard output contains a versioned JSON report with the number of checkouts examined, overlapping paths and owners, and the optional semantic advisory. Exit 0 indicates a complete Git scan even when overlaps exist. Exit 1 indicates partial Git coverage or an output failure. Exit 2 indicates invalid arguments. Each scan is bounded to 24 managed checkouts, 8,192 paths per checkout and 256 overlapping paths. Configuring `SINUS_BDIFF_LIVE` to an absolute trusted bdiff-live executable outside the checkout enables an additional local advisory.

### Review a worktree

Commit the changes in the owner’s checkout. Choose **Review** for that worktree and verify the destination, both revisions and the diff. Split changes if the diff exceeds 128 KiB. Run project checks before **Approve this revision**. Git approval is separate from review of the child report.

Choose **Merge approved revision** for a local fast-forward into the clean, checked-out base branch. If the branches diverged, integrate the base in the owner checkout, resolve conflicts, commit and review again. After integration, check for untracked and ignored files before choosing **Remove merged checkout · keep branch**.

## GitHub

Open **View → GitHub** and verify the project path shown. The panel reads the current project folder in Sinus or the open project in Serum. Select a section to load it, select a row to expand its details and use **Refresh** to request current results. **Open on GitHub** opens linked items in your browser.

- **Local changes** and **Commits** use your local Git installation. Inspect the branch, staged and unstaged changes, untracked files and conflicts, or browse recent commits. The panel shows up to 100 changes and 50 commits.
- **Overview**, **Pull requests**, **Issues** and **Actions** use GitHub CLI. Install `gh`, run `gh auth login` from a terminal and verify access with `gh auth status`. Restart Sinus after installing the CLI. Choose a repository with a GitHub remote. Lists show up to 30 open pull requests, 30 open issues or 30 recent workflow runs.
- Choose **View → Source Control** to [commit local changes](#review-and-commit-local-changes). Use the GitHub panel for the remote actions below.

### Preview and send a GitHub change

Open **View → GitHub** and select **Issues** or **Pull requests**. Sinus uses the account signed in to GitHub CLI. Verify the active account with `gh auth status` before sending. The account needs permission for the requested action.

| To do this | Choose |
| --- | --- |
| Create an issue | **New issue**. Enter the repository as `owner/name`, a title and any details in **Body**. |
| Open a pull request | **New pull request**. Enter the repository, title, **Published head branch** containing the changes and **Destination base branch** receiving them. Push the head branch first and choose a different base branch. |
| Discuss or close an item | Expand a row and select **Comment** or **Close**. |
| Reopen a closed item | Choose **Reopen by number** in the correct section and enter its positive number. |
| Submit a pull request review | Expand the pull request and choose **Approve**, **Request changes** or **Review comment**. Include review text for the last two. **Comment** posts an ordinary conversation reply. |

Use **Add a line** to continue the body on another line. Choose **Preview change** and verify the action, repository on GitHub.com, item number or branches and outgoing text. Use **Back to editing** to revise the draft and preview it again. **Cancel** discards it. Only **Confirm and send to GitHub** submits the change under your signed-in account.

Choose **Refresh** after success. If GitHub CLI times out or the result is uncertain, check the item on GitHub before retrying to avoid a duplicate. A title must fit on one line within 256 bytes. The body limit is 64 KiB.

### Review and commit local changes

Save the files you want to include. Open **View → Source Control** and check the project path and branch. Select a filename under **Changes** to review its diff against the Git index. **Stage** adds the file's saved changes to the index. Under **Staged changes**, select the filename to review what will go into the commit. **Unstage** keeps your edits in the working tree.

Check the entire staged list, including files staged outside Sinus. Enter a message, choose **Commit staged…** and review the branch and message before selecting **Confirm commit**. This creates a local commit. Use **Refresh changes** after running Git elsewhere.

### Resolve a Git conflict

Open a conflicted file in Serum. Read the branch labels above the marked sections. **Accept Current Change**, **Accept Incoming Change** and **Accept Both Changes** replace one conflict in the unsaved draft. Check the surrounding lines, edit the result and save. If you keep both versions, check for duplicated declarations and skipped edits.

For a side-by-side review of a UTF-8 file up to 1 MiB, choose **Compare Changes** at a conflict or **Resolve in Merge Editor** on the editor toolbar. You can also open **View → Source Control** and select the filename under **Merge Changes**.

1. Read the labels on **Incoming** at left and **Current** at right. **Result** below is editable. In a rebase, check which revisions the labels identify before choosing a side.
2. Choose **Previous** or **Next** to select a block. **Take Incoming**, **Take Current** and **Take Both** affect that block. **Take All Incoming** and **Take All Current** apply across the file.
3. Edit **Result** as needed. Use **Undo** or **Redo** to revisit a decision. **Cancel** closes the comparison without saving the merge draft.
4. When all markers are gone, choose **Accept Merge** to put **Result** in the unsaved editor draft. Review the file in Serum. Use **Undo merge change** or **Redo merge change** to revisit the edit, then choose **Save** to write the file. If the checkout, file or editor draft changed during review, preserve your changes separately and reopen the comparison.
5. Saving leaves the file unstaged. In **View → Source Control**, choose **Preview** beside the file under **Merge Changes**. If the preview was already open, choose **Reload file**. Verify the saved text and choose **Stage this file**. Review **Staged changes** before committing. Repeat for each remaining conflict.

## Serum IDE

### Open, create and save files

1. Set **Project folder** in Sinus and select **View → Serum IDE**. Under **Files**, select a directory to browse or a file to open. **Up** goes to the parent inside the project. **Refresh** updates the directory listing while keeping open buffers.
2. To create a file, navigate to its destination, select **New file**, type a single filename such as `notes.md` and press **Enter** or select **Create**. Creation writes an empty file immediately. Save after adding content.
3. Open up to 64 tabs, with six visible at a time. A dot marks unsaved edits. Use **Previous** and **Next** to move through 100-line pages. **Page top** restores the start of a page after a jump. Use **Ctrl+Page Up** and **Ctrl+Page Down** to cycle through tabs. **Ctrl+Shift+E** searches filenames and paths across open tabs. With more than six tabs, **All tabs** opens the same picker. Use arrows or **Page Up** and **Page Down**, then **Enter** to switch or **Esc** to cancel.
4. Select **Changes** to compare the active buffer with its opened or last saved version. The view shows up to 100 changed lines. Select **Edit** to resume typing. **Save** or **Ctrl+S** writes the active file after checking the disk version. Open **View → Source Control** to review saved changes against Git.
5. Use **Close** to close a tab. If prompted, save or confirm that you want to discard the edits. **Back to Sinus** keeps tabs open. Finish unsaved work before switching projects.

Serum accepts regular local UTF-8 text files up to **1 MiB and 30,000 lines** with LF, CRLF, or a mix of the two. New line breaks inherit the nearby line ending. Use an absolute local project path. The file browser excludes linked paths and Git internals. For ordinary typing, selection and undo operate within a single line.

### Navigate and replace text

Open **Find** with a file active. Leave the field empty to list recognizable declarations, Markdown headings or configuration sections. Enter text to search the current buffer, including unsaved edits. Search ignores ASCII letter case and displays the first 100 matching lines. Select a result to jump there. In the Blood theme, Find marks matches in red on preview lines and on lines outside the active input. Clear the search or leave Find to remove the marks.

For replacement, enter the exact spelling and capitalization in the search field. Fill in the replacement or leave it empty to remove the matched text. Select **Replace all** and then **Confirm replace all**. Replacement matches literal, case-sensitive text on individual lines throughout the active file. Review **Changes** before saving. A search for `name` can show `Name` while replacement changes only `name`.

### Rename a symbol

In a trusted project, place the caret on the identifier and press **F2** or choose **Edit → Rename symbol**. Enter the **New name** and choose **Preview symbol rename**. The [local language server](#use-a-local-language-server) identifies uses of that symbol, including those in files you haven’t opened.

Review the changes with **Next file** and **Next lines** in groups of 20 lines. Choose **Cancel** to leave the files as they are or **Apply workspace edit** to update the editor buffers. All affected files must fit within the 64-tab limit. The preview allows up to 16 MiB of original and edited text combined. Save each tab to write the edits to disk. To reverse the last workspace edit, reopen **Rename symbol** and choose **Undo last workspace edit** while the affected tabs are still open and match the applied text. Serum checks all targets before updating any buffer. If a draft or disk file changed, request a fresh preview. Save the restored tabs to write the undo to disk.

For a local search without a server, check **Spelling to match in open files** and choose **Preview spelling matches**. Serum matches whole identifiers by exact spelling across open Blood, C, C++, Go, JavaScript, Python, Rust and TypeScript files. It skips recognized strings and comments and lists files it skipped because of ambiguous syntax. Check for unrelated names in different scopes before choosing **Apply rename**. Save each affected tab.

### Read code and ask a question

Serum highlights code around the line you’re editing. **Preview file** opens a read-only view with the current line colored too. Select **Edit file** to resume typing. **Comment** toggles the current line's comment prefix when available.

The minimap on the right shows the whole file and highlights the visible lines. Click a point on the map to jump to that part of the file.

Choose **Split editor** to compare two open tabs. With at least two tabs open, choose **Split this file** to view different parts of one buffer. Click a pane to activate it. Each view keeps its own position. Both views of a file share edits. Choose **Close split view** to return to one pane.

To see the conversation beside the editor, widen the window to at least 980 points and select **Show chat**. For a separate window, choose **View → Pop out chat**. Verify the target above the message field. Opening a file leaves its contents out of the prompt. Save first and mention the relative path and line number so an agent with read access can find the same code. In Worktrees mode, check which checkout contains the change.

### Arrange the workspace

In Serum, open **View** to move the project sidebar or terminal. **Move sidebar right** and **Move sidebar left** switch sides. **Move terminal to top** and **Move terminal to bottom** place the integrated terminal above or below the editor.

Choose **Pop out sidebar**, **Pop out chat** or **Pop out terminal** to move that pane into its own window. Close the detached window or choose its **Redock** action in **View** to return it to Serum. If the terminal is hidden, open **View → Terminal** to see it. **Reset layout** docks all three panes, restores the sidebar to the left and places the terminal below the editor.

### Open a terminal

In Serum, select **View → Terminal** to start the integrated shell in the project root. Type a command such as `git status --short` and press **Enter**. Use **Up** and **Down** to browse the last 100 commands. Choose **Previous terminal page** or **Next terminal page** to browse output. Drag across the output and press **Ctrl+C** to copy your selection. **Hide terminal** keeps the session available when you reopen it in the same project. **Restart terminal** starts a fresh shell. Use **Interrupt command** to interrupt a running job. **View → Pop out terminal** moves this session to its own Sinus window. For full-screen programs or interactive keystrokes, use **Open terminal in a separate window** to launch an external shell.

Choose **Edit → Preferences → Serum IDE → Terminal shell** to set the shell for future launches. Restart the terminal to use the new setting.

- **Linux** uses Bash when available and falls back to `sh` in **Auto** mode. Select **System** for `sh` or **PowerShell** for `pwsh`. To launch a separate window, Sinus needs `setsid` from util-linux and a desktop terminal such as `x-terminal-emulator`, `gnome-terminal`, `konsole` or `xterm`.
- **Windows** tries Bash, PowerShell and Command Prompt in **Auto** mode. **Bash** can use Git for Windows. **PowerShell** prefers `pwsh.exe` and falls back to Windows PowerShell. **System** opens `cmd.exe`.

### Complete, format and lint code

Type the start of an identifier in an editable line. Select **Suggest** or press **Ctrl+Space**. Serum finds up to ten completions from the active file, other open tabs and language keywords. Select a suggestion to replace the word at the caret. For Blood, place the caret after a qualified prefix such as `std.text.` and select **Signatures** to look up matching declarations with the local Blood compiler. Read the results in **Output**.

For language-specific results, see [Use a local language server](#use-a-local-language-server). Run formatters and linters only in trusted projects. They can load code from project dependencies and configuration.

- **Format** sends the active buffer, including unsaved edits, to the tool for that file. Review the result in **Changes** and save when ready. If you edited or closed the draft while the tool ran, reopen the current draft and retry.
- **Lint** reads saved code. Save every dirty tab first. Examples include project-local ESLint or Stylelint, Ruff for Python, ShellCheck for shell scripts, Clippy for Rust and Blood's own linter. Read the diagnostics in **Output** and select **Dismiss** to close them.

#### Choose a formatter

Open **View → Toolchains** and select **Rescan** after adding a tool to an existing search folder. Restart Sinus after changing PATH. Keep host executables outside the workspace. Install Prettier inside each trusted project that needs it.

| File type | Local formatter | Format selection |
| --- | --- | --- |
| JavaScript, JSX, TypeScript, TSX, JSON, JSONC, JSON5, CSS, SCSS, Less, HTML, Vue, Markdown, YAML and GraphQL | Node.js runs the project’s Prettier from `node_modules`. | Yes |
| C, C++, Objective-C, Objective-C++ and CUDA | `clang-format` | Yes |
| Python | `ruff format` when Ruff is available, otherwise Black. A Ruff error stops the request. | Whole file only |
| Go source files | `gofmt` | Whole file only |
| Rust | `rustfmt` | Whole file only |
| POSIX shell, Bash and mksh | `shfmt` | Whole file only |

**Format selection** keeps the surrounding text intact. If a formatter expands its edits beyond the selection, select the enclosing statement and try again. **Format document with LSP** and **Format selection with LSP** use the active language server when it advertises the corresponding operation. These commands can also format languages outside the table.

To set indentation for one language, open a file in the editor and go to **Preferences → Serum IDE**. Under the language name, choose **Tab** or **2**, **4** or **8 spaces**. The setting applies to other files of that language, including in other projects. Choose **Use editor** to inherit the editor’s indentation setting. LSP formatting requests use the same indentation as the Tab key. External formatters follow their own rules and project configuration.

### Use a local language server

Use language servers only in trusted projects. They run with your permissions, can execute project code and receive unsaved text. Serum uses the Language Server Protocol (LSP) directly and keeps one server session active at a time. It reuses that session across requests for the same language family.

Choose **Set up Blood** for Blood. For other languages, install the server for the file you want to edit and make its executable available on PATH. Restart Sinus after changing PATH.

| Language | Server executable |
| --- | --- |
| Blood | `blood lsp --stdio` via the configured compiler |
| C, C++, Objective-C, Objective-C++ | `clangd` |
| C# | `csharp-ls` |
| Go | `gopls` |
| Rust | `rust-analyzer` |
| Python | `pylsp` or `pyright-langserver` |
| JavaScript, TypeScript, JSX, TSX | `typescript-language-server` |
| JSON and JSON with comments | `vscode-json-language-server` |
| HTML | `vscode-html-language-server` |
| CSS, SCSS, Less | `vscode-css-language-server` |
| YAML | `yaml-language-server` |
| Lua | `lua-language-server` |
| Zig | `zls` |

Open **Edit → Preferences → Serum IDE** to control what happens as you type.

- **Local language servers** is off by default. Turn it on to keep open files in the active language family synchronized with the server and receive diagnostics in the background. Manual commands can start a server even with this preference off.
- **Automatic suggestions** is on by default. It shows local completions as you type. With both settings on, Serum can also request server completions and signature help as you type arguments. Use **Ctrl+Space** for local suggestions at any time.

Open **Edit → Intelligence** to search for symbols and review results. Choose **Back to editor** to return to your file.

| To do this | In Serum |
| --- | --- |
| Complete a name or inspect its type | Place the caret in the code and select **Language server completions** or **Language server hover at caret**. Selecting a completion can also insert an import in the same file. Review **Changes** before saving. |
| Navigate a symbol | Press **F12** for **Go to definition** or **Shift+F12** for **Find references**. Select a result to jump to its location. |
| Find a declaration | Choose **Edit → Document symbols** for the current file or **Edit → Workspace symbols** to search the project. Enter a query and press **Enter** for a workspace search. |
| Check a function call | Place the caret inside the argument list and choose **Edit → Signature help**. |
| Review diagnostics | Choose **Edit → Problems** and select an issue to jump to its location. You can also hover over a marker beside the line number to read the message or click it to visit the reported column. |
| Refactor code | Choose **Edit → Code actions** at the caret or **Edit → Organize imports** for the file. Select an action to [review and apply its edits](#rename-a-symbol). |

Available actions depend on the server and the code at the caret. For example, a server may offer to extract a function or inline a variable. Serum accepts direct text edits to existing project files and skips actions that require running a server command or creating, moving or deleting files.

## Toolchains

Open **View → Toolchains** to see which local executables Sinus found and read setup instructions for each language. Install the required tool and choose **Rescan** to search PATH again. If a new installation changed PATH, restart Sinus so it inherits the updated environment.

A detected executable is the first step. Restore your project's dependencies and check that its configuration files are present. For example, a TypeScript check needs Node.js, a local TypeScript installation and `tsconfig.json`. Use **Terminal** to prepare the project.

## Check and Test

Save **all** edited tabs first. Open the source file you want to check or select a project manifest such as `Cargo.toml` or `go.mod` to target its folder. With no active file, Sinus looks for a recognized project manifest in the root. Run **Check** or **Test** and read the output beneath the editor. Run tools only in trusted projects. Builds and tests can execute project code.

| Active language | Check | Test |
| --- | --- | --- |
| Blood | `blood check` | `blood test` |
| C#, F#, Visual Basic | .NET build without restore | .NET test without restore |
| Rust | Cargo check in frozen mode | Cargo test in frozen mode |
| Go | Build the module's packages | Test the module's packages |
| Java | Offline Maven compile or Gradle classes, or compile a single file with `javac` | Offline Maven or Gradle tests |
| TypeScript, TSX, JSX | Project-local TypeScript with `tsconfig.json` and no emitted code | Use your project's test runner in Terminal |
| Python | Compile the active source for syntax errors | `unittest` discovery |
| JavaScript | Node syntax check | Node test runner |
| Ruby | Ruby syntax check | Rake test task |
| PHP | PHP lint | Project-local PHPUnit |
| C, C++, Objective-C, Objective-C++ | Compiler syntax check | Configured CTest suite |

Install toolchains and restore dependencies before running project commands. Restart Sinus after changing PATH. Each run has a five-minute limit and Sinus shortens long diagnostics. For a complete log or custom build flags, run the command in **Terminal**.

## Debug

Save all tabs and choose a trusted project. Debugging runs project code with your account permissions. Open the entry file in Serum and select **View → Debug** or press **F5**. Check the target path in the panel.

### Debug in Serum

Serum uses the Debug Adapter Protocol (DAP) to control Python, C, C++ and Blood programs. The integrated debugger passes selected runtime paths, temporary directories, locale and desktop settings to the adapter. It leaves chat provider API tokens and arbitrary project environment variables out of that environment. Debug only trusted programs. They run with your user permissions. For Python, install `debugpy` in the interpreter Serum uses (`python3` on Linux). Verify that installation with `python3 -I -c "import debugpy.adapter"` on Linux. The adapter must be available in isolated mode. For Blood, select **Build with symbols** first.

| Platform | Native debugger and target |
| --- | --- |
| Linux | Install LLVM with `lldb-dap` on PATH or under `/usr/lib/llvm-*/bin/`. For `main.cpp`, build an executable ELF file named `main` beside the source. For example, run `g++ -g -O0 main.cpp -o main` in the source directory. |
| Windows | Install LLVM with `lldb-dap.exe`. For `main.cpp`, compile with debug symbols and put `main.exe` beside the source. |

Rebuild after editing C or C++ source. Serum checks that the executable is at least as recent as the source file.

Click the gutter beside a line to toggle a breakpoint. A dot marks the breakpoint. Serum keeps breakpoints for one file at a time. Open **Debug** and choose **Start debugging**. Use **Pause** while the program runs.

When the program stops, choose a frame in **Call stack** to inspect **Locals** or use **Show in editor** to visit the source. An arrow marks the stopped line. Use **Step over**, **Step into**, **Step out** or **Continue** to advance. **Stop** ends the session.

### Debug in a separate console

Choose **Launch console debugger** for Python, C, C++ or Blood, or **Launch debugger** for the other targets below. Enter the commands in the separate console. On Linux, a separate console needs a desktop display, `setsid` from util-linux and a [supported terminal](#open-a-terminal).

| Target | Preparation and launch |
| --- | --- |
| Python `.py` | Install Python 3 for `pdb`. Try `step`, `p name`, `continue` and `quit`. |
| JavaScript `.js`, `.mjs`, `.cjs` | Install Node.js for `node inspect`. Use `cont` to continue and `repl` to inspect values. |
| Ruby `.rb` | Install Ruby and the `debug` gem for that Ruby installation. Try `info locals` to inspect variables. |
| .NET application `.dll` | Install `dotnet` and `netcoredbg`. In **Files**, select a built application DLL with matching symbols. Set a breakpoint such as `break Program.cs:10` and enter `run`. |
| C and C++ | Install LLDB or GDB. Compile with debug symbols and put the executable beside the source file with the same base name. For `main.cpp`, Serum launches `main` on Linux or `main.exe` on Windows. Rebuild after edits. |
| Blood `.blood` | Open an executable project containing `package.blood`. Set up Blood and install LLDB or GDB. Windows x64 also supports CDB. Select **Build with symbols** first. When the panel shows the executable, choose **Launch console debugger**. |

The Blood build uses `blood build --dev --symbols --offline` and creates a new `.pulse-debug-*` project folder. Look there for `program` on Linux or `program.exe` and `program.pdb` on Windows. Prepare dependencies before building. If the project produces a library or the compiler cannot emit symbols, the panel reports the missing output. Rebuild after editing the source.

### Language support

Serum detects filenames and extensions, including names such as `Dockerfile`, `Makefile`, `.env.local` and `CMakeLists.txt`. The detected name appears beside the file path. Unknown files open as plain text.

Editing profiles also cover languages such as Kotlin, Swift, Lua, GDScript, SQL, PowerShell, Bash, HTML, CSS, Vue, Markdown, JSON, YAML, TOML, XML and shader languages. Imported themes map supported TextMate scopes and semantic colors to Serum’s lexical token roles. The active line retains syntax colors and Find highlights. Rules requiring language-server token modifiers are skipped. Each profile supplies a subset of indentation, line comments, symbol detection and syntax colors. The table above lists the built-in project tools. Use **Terminal** for other languages and runners.

## Extensions and appearance

**Sinus → Extensions** manages agent-related listings and app appearance. **Installed** shows local registrations. Select **Rescan** after changing a skill, plugin or connector in its host CLI. An entry can still appear when disabled or stale. In **Browse**, use **Refresh catalogs** to fetch public listings and search by name or provider. Sinus caches the listings. Use the host CLI to install and authorize external tools.

- **Themes** starts with **Material Dark+**. To switch back to **Blood**, choose **More themes** in Appearance, then **Installed** → **Blood** → **Apply**. **Restore default** selects Material Dark+. Saved theme choices carry over when you upgrade.
- The Sinus interface uses **Montserrat** by default. Open **Fonts** to change it. The Sinus and Serum logos keep their Montserrat SemiBold lettering with every interface font. Browse the offline Google Fonts and Nerd Fonts catalogs. The installer includes Montserrat, Kripa, Fira Code and Fira Mono with their licenses. **Install and apply** downloads a face and its license notices. Use **Restore default** to return to Montserrat. Choose **Regular**, **Bold**, **Italic** or **Bold Italic** when the matching static face is available. Sinus falls back to Montserrat if a face cannot load. Switch away from an active private face before choosing **Remove from cache**.

**Serum IDE → Extensions** loads local commands and themes. To try one, select **Open folder**, create a subfolder named `plasma-starter` and copy the [starter manifest](../examples/plasma-starter/plasma.json) into it as `plasma.json`. Select **Reload**, place the caret in an open file and try **Insert todo** or apply the **Dusk** theme. Review the inserted text before saving. Move the folder out of the extensions directory and reload to remove the package. [Write a Serum extension](plasma-extensions.md) · [Manifest schema](plasma.schema.json)

### Browse Open VSX

Open **View → Marketplace → Browse**. Enter a name or keyword and select **Search**, or leave the field empty to browse the registry. Sinus sends the query to Open VSX. Choose **Details** to check the extension ID, publisher, version and license. Choose **Review install…** and **Confirm install** to download and unpack that version locally.

Select **Open Import preview** to review supported contributions. Choose **Install converted themes and snippets** to add those items to Serum. You can reopen a downloaded version from **Marketplace → Installed**. Installing the archive leaves extension code inactive. Review commands individually before running them. See [VS Code compatibility](vscode-compatibility.md) for the APIs Serum supports.

### Import a VS Code extension

1. Unpack the extension locally. Locate the folder containing its `package.json`. For a VSIX archive this may be the inner `extension` folder.
2. Select **Serum IDE → Extensions → Import VS Code extension**. Enter the full path of that folder and select **Preview**. Sinus reads the manifest and contribution files without executing extension code.
3. Review the conversion report and select **Install converted themes and snippets**. Serum converts supported colors and snippets into local package data. Return to **Extensions** to apply a theme or insert a snippet. Review any inserted text in **Changes** before saving.

### Run a trusted extension command

Open a project file, preview the extension and find **Extension commands**. Installing converted themes and snippets is optional. The local Node.js host supports CommonJS and ES modules. Use `.cjs` for CommonJS or `.mjs` for ES modules. For `.js`, Sinus checks the `type` field in `package.json`. See [host setup and examples](vscode-compatibility.md#try-uppercase-selection-or-line) for Windows and Linux.

1. Choose **Review…** beside the command. Check the source folder, command ID and active file. Approval shares **all open project tabs**, including unsaved text. Save and close any tabs you want to exclude from the editor snapshot. The combined text must fit within 3 MiB.
2. Choose **Add next** for each additional command, up to eight in total. Check the sequence in order and use **Remove last** to correct it. Choose **Cancel**, **Trust and run once** or the button showing the reviewed command count. Approval starts one Node.js process with a 30-second limit for the whole sequence and **your full user permissions**. It runs before you see any edits and can write files, start programs and use the network.
3. Review **Changes** in every affected tab. Serum applies the returned edits to the open tabs as one batch. Save each file when ready. Discarding a buffer edit leaves any changes the extension made directly on disk in place.

A command can ask a registered provider for definitions, references, document symbols, rename edits or signature help while it runs. Choose **Show file diagnostics** for Problems or **Show hover at caret** for Intelligence. **Allow static text panel** displays formatted text. For a panel with local show/hide buttons, select **Allow an interactive panel proposal** when reviewing the command. After it runs, reopen **Import**, read the proposed markup and choose **Open this panel once** or **Dismiss panel**. The [compatibility guide](vscode-compatibility.md#what-runs) lists the supported calls.

### Review a browser-only command

In **Import**, preview a folder with a `browser` entry and no `main` entry. Under **Browser commands**, choose **Review** beside the command ID. Read the script and check its path. Choose **Run this browser command once** to allow a message or a local panel, or **Dismiss browser command** to cancel. A changed entry requires another preview and approval. The [supported syntax](vscode-compatibility.md#browser-only-commands) excludes project, file and network APIs.

## Preferences

Choose **Edit → Preferences** or press **Ctrl+,** to open **Preferences**. **Restore defaults** resets the controls on this page.

- Under **Sinus**, toggle **Thread sidebar**, **Confirm thread deletion** and **Tooltips**. Set **Tooltip delay** from instant to two seconds.
- **Maximum agent jobs across all projects** allows 1, 2 or 3 jobs to run at once. Open a project conversation to set **Worker limit for this project**. A lower value limits that folder’s share of the global pool. **Use profile** removes the override. Running and queued work share 12 slots. If a message needs more slots than are available, Sinus keeps the draft. Send it again when every recipient fits.
- Under **Serum IDE**, set **Editor font size** from 10 to 24 points. Choose **Language** for automatic indentation width or select 2, 4 or 8 spaces. Enable **Wrap long lines** to continue source lines at the pane edge while preserving the file’s line endings. Toggle **Auto-indent**, **Line numbers**, **Highlight current line** and **Chat beside the editor** independently. **Terminal shell** sets the shell for new sessions. **Compact spacing** tightens chat and code rows. Choose **Tab** for literal tabs. **Show whitespace** is off by default. It marks spaces (·) and tabs (→) in previews and inactive lines. The active line shows counts for spaces, tabs and trailing whitespace.
  - **Programming ligatures** is on by default. The bundled **Fira Code** includes Powerline symbols and visually joins operators such as `!=` and `=>`. Turning ligatures off selects **Fira Mono**. Sinus uses the bundled **Fira Code** for seven Powerline symbols missing from Fira Mono. Nearby operators stay separate. The characters in the file stay the same. Nerd Fonts are optional downloads under **Extensions → Fonts**.
- **Serum layout** saves pane positions. Turn on **Sidebar on the right** or **Terminal at the top** to change the docked positions. **Pop out sidebar**, **Pop out chat** and **Pop out terminal** each control one window. Use **Reset layout** to restore just the [workspace arrangement](#arrange-the-workspace).
- **Window** lets you keep Sinus above other apps with **Always on top**. A size preset resizes the window immediately and sets the size for future launches.

Open **View → Window** for **Compact** (960 × 640), **Standard** (1100 × 740) or **Wide** (1440 × 900). Use Standard or Wide for side-by-side chat. You can also toggle full screen, the sidebar and, while Serum is open, editor chat. On Windows, press **Alt+Space** for the Windows menu to move, minimize, maximize or restore Sinus.

## Keyboard shortcuts

The table lists the default keys. In the main window, choose **Edit → Preferences → Keyboard shortcuts** to change Open Help, Open Preferences or Toggle the sidebar. Each command can use its default, **F6**, **F7**, **F8** or **Off**. To move a key marked **used**, first change the command that owns it. **Reset shortcuts** restores all three defaults and keeps your other preferences. Help shows the current keys.

| Where | Keys | Action |
| --- | --- | --- |
| Sinus | **Alt+F / Alt+E / Alt+V / Alt+H** | Open File, Edit, View or Help |
| Sinus | **Alt+Left / Alt+Right** | Navigate back or forward |
| Sinus | **F1** | Open Help |
| Sinus on Windows | **Alt+Space** | Open the system menu |
| Sinus | **F11** | Toggle full screen |
| Sinus | **Ctrl+,** | Open Preferences |
| Sinus | **Ctrl+B** | Toggle the conversation sidebar |
| Open panel | **Esc** | Close the panel |
| Message field | **Enter** | Send to the selected target |
| New file field | **Enter** | Create the named file |
| Theme search | **Enter** | Search the theme catalog |
| Serum IDE | **F2** | Open Rename symbol |
| Serum IDE | **F12** | Go to definition |
| Serum IDE | **Shift+F12** | Find references |
| Serum IDE | **F5** | Open the Debug panel for the active file |
| Serum IDE | **Ctrl+Backtick** | Open the project terminal |
| Terminal command field | **Enter** | Run the command |
| Terminal command field | **Up** or **Down** | Browse command history |
| Serum code field | **Ctrl+Space** | Suggest completions for the typed prefix |
| Serum code field | **Ctrl+S** | Save the active file |
| Serum code field | **Tab** | Insert indentation |
| Serum code field | **Enter** | Split the line at the caret |
| Serum code field | **Backspace** at the start of a line | Join it to the preceding line when the selection is empty |
| Serum code field | **Up** or **Down** | Move to the preceding or following line |

## Agent guide and local events

Choose **Help → Agent guide** to find a task, follow the steps and check the expected result. For example, search for `worktree` to check where an agent is editing. If a search returns no topics, try one keyword.

From the directory containing the Sinus executable, use the same local guide and event log in a terminal. Both commands work offline. They read local data without starting a model, sending a provider request or running scheduled jobs.

| Goal | Windows PowerShell | Linux |
| --- | --- | --- |
| List guide topics | `./Sinus.exe --agent-help` | `./sinus --agent-help` |
| Find a task | `./Sinus.exe --agent-help "worktree"` | `./sinus --agent-help "worktree"` |
| Inspect recent activity | `./Sinus.exe --agent-log` | `./sinus --agent-log` |
| Trace GitHub operations | `./Sinus.exe --agent-log github` | `./sinus --agent-log github` |

The guide returns one JSON object with steps, checks and common errors. The log command returns up to 30 valid matching records as JSON Lines, oldest first. Use the lowercase component name to filter before the limit applies. [Read the event fields, group a request and troubleshoot gaps](diagnostics.md).

### Inspect an MCP connector response

Save the JSON-RPC response from your MCP host’s `initialize` or `server/discover` request. From PowerShell, run `Get-Content -Raw reply.json | ./Sinus.exe --inspect-mcp`. On Linux, run `./sinus --inspect-mcp < reply.json`.

Sinus reads up to 64 KiB from standard input and prints the advertised tools, prompts, resources, skills, directory-read, events and tasks capabilities as booleans. The inspection runs offline and leaves the connector’s permissions with its host. An invalid response or an oversized input returns exit code 2.

## Privacy and local files

Sinus launches CLI processes on your PC. Each CLI controls its account, permissions, network requests and billing. A live prompt can send source context to a provider. A broadcast can send it to several. A worktree separates files while retaining your account's permissions. Keep credentials in the provider's sign-in flow. Prompts can appear in process arguments.

Run one instance at a time. Close Sinus before copying these files for backup. Find the data folder for your account here.

- **Windows** uses `%LOCALAPPDATA%\Pulse`.
- **Linux** uses `$XDG_DATA_HOME/pulse` when `XDG_DATA_HOME` is an absolute path. Otherwise it uses `~/.local/share/pulse`.

| File or folder | Contents |
| --- | --- |
| `agreement.txt` | Local acknowledgment of the [first-launch notice](#license-and-first-launch) |
| `events.jsonl` and `events.jsonl.1` | [Local diagnostic events](diagnostics.md) and one previous file, rotated at 1 MiB |
| `pulse-history.json` | Plain-text messages, drafts, project paths, agent session IDs, preferences, saved views, thread instructions, pin paths, scheduled prompts, Space items and comments |
| `editor-drafts.json` | Plain-text unsaved buffers and their original versions for recovery on normal exit |
| `harnesses.json` | Optional custom executable paths and argument templates |
| `extensions.json` | Cached public extension metadata |
| `extensions/` | Local Serum package folders |
| `open-vsx/` | Extension versions unpacked from Open VSX |

Deleting a conversation removes its Sinus record. Native CLI histories, provider records, project files and Git worktrees have separate lifetimes.

## Troubleshooting

If Windows reports that `VCRUNTIME140.dll` is missing, install or repair the [Microsoft Visual C++ v14 Redistributable (x64)](https://aka.ms/vc14/vc_redist.x64.exe) and reopen Sinus.

| Symptom | What to do |
| --- | --- |
| Every reply says **Demo** | Enter an existing absolute folder in **Project folder**, select a signed-in CLI and send a fresh message. |
| **CLI missing** or sign-in fails | Look up the CLI with `command -v codex` on Linux or `Get-Command codex.exe` in Windows PowerShell. Substitute the agent’s executable name. Verify sign-in there, restart Sinus and check **Agents**. For a broadcast, check every enabled participant. |
| An agent fails or times out | Check the failure text, account, model ID and native session before retrying. CLI calls time out after five minutes. Sinus marks interrupted requests failed on restart. |
| Worktree setup fails | Verify Git is on PATH, the repository has a commit and its parent directory is writable. Inspect `git worktree list` for an existing checkout before changing anything. |
| A language server command fails | Open a supported source file and check the [server executable](#use-a-local-language-server) on PATH. Restart Sinus after installation. If navigation works but a refactoring is missing, check whether the server offers direct text edits at the caret. |
| A workspace edit fails | Close unrelated tabs to make space, check for files changed since the preview and request a fresh preview. Serum validates all targets before applying the edits. |
| A file fails to open | Check UTF-8 encoding, size, line count and consistent line endings. Close a tab if 64 are already open. |
| **File changed on disk** | Copy your edits somewhere safe. Reopen the file to load the external version, reconcile both copies and save. **Refresh** only updates the file list. |
| Serum restores unsaved edits | Review **Changes** before saving. If Sinus cannot read its drafts, preserve a copy of `editor-drafts.json` before editing further. |
| GitHub lists fail | Verify the project path, run `git remote -v` and check `gh auth status` in **Terminal**. Confirm that this account can read the repository. Local changes and commits need only Git. |
| A check cannot find a tool | Save all tabs, open the intended manifest and verify the executable in a new terminal. For a Windows batch launcher such as `gradlew.bat`, run it directly in the terminal. |
| A Serum extension is missing | Check for exactly one folder level between `extensions` and `plasma.json`. Validate the manifest and select **Reload**. One invalid command can prevent the package from loading. Serum loads up to 64 packages with up to 32 commands and 32 themes each. |

## Frequently asked questions

**Can I work without an account?** Yes. Leave the project blank for demo chat. Enter a local path to edit files and use installed project tools. Account requirements for live chat depend on the chosen CLI and provider.

**Why can I see a reply in All agents but not on another agent's tab?** Each agent tab shows that participant's messages and replies. Select **All agents** to compare the full turn.

**Why is an agent missing my latest change?** Save the file, check the path and verify the agent's checkout. Worktrees start from committed files. Ask the agent to inspect the specific path in its checkout.

**Where do I respond to permission prompts?** For CLI agents that return a completed reply, use the native CLI for interactive tasks. For [Aorta](#chat-with-aorta), review the proposal at the latest edit prompt and choose **Apply edit** or **Decline edit**.

**Where can I find the app build instructions?** See [Build and verify](../README.md#build-and-verify) for platform prerequisites and build commands.
