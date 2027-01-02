<p align="center">
  <img src="docs/brand/sinus-hero.svg" alt="Sinus" width="100%">
</p>

# Sinus · A native workspace for AI coding agents

**Written in the [Blood programming language](https://github.com/anomalyco/blood).** Sinus brings local agent CLIs and the [**Serum IDE**](#serum-ide) into one desktop app for Windows and Linux. Ask several agents the same question, open the code behind their answers and test the change yourself.

> The 0.3.0 candidate introduces Harness Studio, Command Center dashboards and the Blood theme.

<p align="center">
  <a href="https://blood-lang.org/"><img alt="Blood 0.0.30" src="https://img.shields.io/badge/Blood-0.0.30-ff6156?style=flat-square"></a>
  <a href="https://github.com/anomalyco/blood"><img alt="Canonical Blood repository" src="https://img.shields.io/badge/Canonical-anomalyco%2Fblood-dc1f3a"></a>
  <a href="#build-on-windows"><img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-22252c?style=flat-square"></a>
  <a href="#build-on-linux"><img alt="Linux x64" src="https://img.shields.io/badge/Linux-x64-22252c?style=flat-square"></a>
  <a href="LICENSE"><img alt="AGPL-3.0-only license" src="https://img.shields.io/badge/License-AGPL--3.0--only-22252c?style=flat-square"></a>
  <a href="docs/blood-scan.md"><img alt="Blood Scanner 0.20.2 · 93/100 (A) · local scan" src="https://img.shields.io/badge/Blood%20Scanner%200.20.2-93%2F100%20(A)-238636?style=flat-square"></a>
  <a href="https://github.com/CoreyRo/Sinus/actions/workflows/blood-scan.yml"><img alt="Blood scan on main" src="https://github.com/CoreyRo/Sinus/actions/workflows/blood-scan.yml/badge.svg?branch=main"></a>
</p>

[Get Sinus](#install-sinus) · [Build a dashboard](#build-an-operations-dashboard-in-command-center) · [Build a harness](#build-an-agent-harness-in-harness-studio) · [Try the demo](#start) · [Connect a CLI](#install-agents) · [Run a local model](#pick-a-model) · [Explore Serum](#serum-ide) · [Build from source](#build-and-verify)

> **Sinus v0.3.0** source candidate · [Published v0.2.0 downloads](https://github.com/CoreyRo/Sinus/releases/tag/v0.2.0) · [Build on Windows](#build-on-windows) · [Build on Linux](#build-on-linux)

## Build an operations dashboard in Command Center

Open **View → Command Center** and choose **Add widget** to add a board, meter or chart. Under **Permissions**, [grant an agent write access](docs/help.md#maintain-a-command-center-dashboard) to the widget it should update.

On **Field release operations**, move cards from **In progress** to **Needs attention** or **Done**. The meter shows 18 of 24 checks reported and the burndown chart shows six left.

![Command Center in the Blood theme with six release cards, a progress meter, a burndown chart and the next handoff](docs/command-center-operations.png)

## Build an agent harness in Harness Studio

In **View → Harness Studio**, connect an approval step to a Markdown search. Have one model draft release notes and another edit them. [Simulate the workflow offline](docs/harness-studio/guide.md#run-the-examples-offline), then choose **Files → Export bundle** to [share a standalone runner](docs/harness-studio/guide.md#export-a-standalone-bundle).

![Harness Studio in the Blood theme with eight connected nodes from search topic through approval, lookup, drafting and review to release notes](docs/harness-studio/builder.png)

## Compare agents in one conversation

![A new Sinus thread on Windows with the TrailNotes project open and Codex selected in the message box](docs/new-thread-windows.png)

### What happens when the sensor goes quiet?

A weather station still shows the last good reading. The sensor stopped reporting an hour ago. Should the app clear the number, flag it as stale or show the timestamp?

![A Sinus demo on Windows where Codex, Claude and Grok suggest how to display a sensor reading after three missed samples](docs/sinus-windows.png)

Ask **All agents**. In the demo above, Codex suggests keeping the timestamp. Claude recommends testing at 29 seconds, at 30 seconds and when the sensor reports again. Grok points out that a sensor may never have sent its first reading. Open **Serum IDE** beside the conversation to check the timeout in `readings.hpp`.

![Serum IDE on Windows showing the 30-second timeout in readings.hpp beside the same conversation](docs/serum-windows.png)

Try the boundary yourself. Put a breakpoint on the comparison, then check the result when the age equals the timeout. If you rename a type along the way, Serum shows the proposed changes across files before you apply them.

<p align="center">
  <a href="docs/rename-preview.png"><img src="docs/rename-preview.png" width="49%" alt="Serum compares the original and proposed code in readings.hpp before renaming Reading to SensorReading across two files"></a>
  <a href="docs/space.png"><img src="docs/space.png" width="49%" alt="Space lists six weather station resources, including the starred stale reading policy and a boundary test matrix"></a>
</p>

[Preview a rename](docs/help.md#rename-a-symbol) · [Debug in Serum](docs/help.md#debug-in-serum) · [Keep the test plan in Space](docs/help.md#work-in-space)

## Start

1. Launch Sinus. Choose **Continue** to open the app after reading the [license notice](#license).
2. Leave **Project folder** empty for a demo with scripted replies. You can explore the conversation before connecting a provider.
3. For a live question, [sign in to an agent](#install-agents), restart Sinus and enter the full path to a trusted project. Choose **Local** or **Worktrees** before sending.
4. Open **Agents**, enable a CLI and select its tab. Try the prompt below. Press **Enter** to send.

> Which file starts this application? Trace the first function it calls and show me how to test it.

Choose **All agents** to compare replies. For a second question, pick a tab or type `@Claude` followed by a space. If you want Claude to critique another answer, quote the relevant lines. Each participant keeps its own context. The project and mode lock after the first successful live reply. Choose **File → New conversation** to switch.

Press **F1** to search the [user guide](docs/help.md). For example, if **Send** is disabled, search for `nonblank` to see what to check. The [keyboard shortcuts](docs/help.md#keyboard-shortcuts) cover chat, editor navigation and debugging.

<details>
<summary>See the Help center on Windows</summary>

![Sinus Help center on Windows showing how to start a conversation, choose an agent login and use worktrees](docs/help-windows.png)

</details>

## Manage work in Sinus

### Local multiagent coding

| What you want to do | How to do it |
| :--- | :--- |
| Compare explanations of the same code | Use **Local** to share one folder. Enable up to seven participants and run up to three jobs at once. |
| Separate changes by author | Choose **Worktrees** in a Git repository. On first use each agent gets its own checkout from `HEAD`. Commit any changes they need first. [Inspect the checkouts](docs/help.md#projects-and-worktrees) |
| Delegate a fix and its review | Use **Subagents** to assign a scope, success criteria and prerequisites. Check the report and record evidence before approving a run or returning findings. [Review a child task](docs/help.md#assign-and-review-child-tasks) |
| Integrate a commit | Inspect the diff and both revisions. Approve the Git revision separately from the child report. Sinus can advance a clean local base when history allows a fast forward. [Review a worktree](docs/help.md#review-a-worktree) |

**Serum and its terminal stay in the original folder.** Run `git worktree list` to find an agent’s checkout. Deleting a conversation leaves its branches and checkouts in place. A worktree separates files. Your operating system account and the tools you launch determine access.

Use **Threads** to search, pin, fork or archive a conversation. **Active** shows work across threads. [Manage conversations](docs/help.md#manage-conversations)

<details>
<summary><strong>Context, scheduled prompts and visual review</strong></summary>

* **Context** adds thread instructions and up to 2 KiB per file from up to four pins. In Worktrees mode each agent reads its own checkout. Review the excerpts for secrets before you approve a linked folder. All recipients use the same copy of linked files. [Choose files](docs/help.md#add-context-to-each-message)
* **Scheduled** queues a prompt for one participant while Sinus is open. Set a total of up to 100 sends and optionally stop on an exact successful reply. Restarting pauses pending schedules. [Review timing and charges](docs/help.md#schedule-a-prompt)
* **Space** keeps notes, slides, sheets and discussions in your local history. Mark a rectangle on a project PNG. For Codex, choose the selection or the entire image and review the draft before sending. [Review an area](docs/help.md#review-an-area)
* Use the [side panel](docs/help.md#use-the-side-panel) for another conversation, the project terminal or a file search. A side chat keeps its own history.

</details>

## Serum IDE

**Serum is the native code editor inside Sinus.** Enter a project folder and choose **View → Serum IDE** to work with local files even without an agent account. **Back to Sinus** keeps your tabs open. Opening a file leaves its contents out of the outgoing prompt.

| Task | In Serum |
| :--- | :--- |
| Find your place | Enable **Wrap long lines** in Serum preferences, search open paths with **Ctrl+Shift+E**, split two files or view two parts of the same draft. [Arrange the workspace](docs/help.md#arrange-the-workspace) |
| Trace a symbol | Use **F12** for a definition, **Shift+F12** for references and **F2** for a rename preview. Review workspace edits and save each affected tab. [Language servers](docs/help.md#use-a-local-language-server) |
| Reproduce a failure | Save your edits and run **Check** or **Test**. Press **F5** for debugging. Step through Python with `debugpy` or Blood, C and C++ with `lldb-dap`. [Toolchains](docs/help.md#toolchains) · [Debugging](docs/help.md#debug) |
| Review a change | **Changes** compares the draft with the saved file. **View → Source Control** shows the Git diff, staging area and local commit controls. [Source control](docs/help.md#review-and-commit-local-changes) |
| Keep the terminal in view | Open **View → Terminal**. Page through output and drag to select text. Pop out the terminal, sidebar or chat and redock it later. [Terminal guide](docs/help.md#open-a-terminal) |

Serum opens up to 64 tabs. Each text file can contain up to 1 MiB and 30,000 lines of text encoded as `UTF-8` with LF, CRLF, or mixed LF/CRLF endings. Ordinary typing, selection and undo work within one line. Save checks the disk version before writing. [File limits and draft recovery](docs/help.md#open-create-and-save-files)

## Why Blood?

Sinus uses the [Blood programming language](https://github.com/anomalyco/blood) for the desktop interface, agent processes and editor. One feature shows why that matters. When you stop a run, the conversation has to distinguish a late reply from the previous attempt and the answer to your retry. Follow that decision from the [run controls](src/chat/run_control.blood) to the [worker code](main.blood) and [offline tests](src/chat/run_control_tests.blood) in the same language.

The [package manifest](package.blood) declares Blood packages for drawing the interface, running a shell, reading terminal output and handling images. The [package lock](package.lock) pins the dependency set. Packaged Sinus includes the runtime components needed to open a project and use Serum. Install the compiler when you want to build Blood projects.

### Set up Blood

In a Blood project, choose **Set up Blood** in the sidebar. Sinus checks for a compiler and guide. If needed, it downloads the pinned Blood 0.0.30 archive, verifies its digest and installs it in the Sinus profile. The thread can then include the compiler and guide paths in agent requests. Select **Blood enabled** to stop sending guidance. **Enable Blood** adds it to another thread. Your system PATH stays under your control.

### Use Aorta for a Blood project

On Windows or Linux x64, [set up the native Aorta executable](docs/harnesses.md#use-the-aorta-tab). Open a trusted Blood project in **Local** mode. Choose **Agents → Aorta → Start chat** and type one line at the current prompt. Review each proposed edit and choose **Apply edit** or **Decline edit**. The interactive tab uses your configured provider and ends when you change threads or projects. Broadcasts, scheduled sends and worktrees exclude this session.

[Using Aorta in Sinus](docs/harnesses.md#use-the-aorta-tab) · [Migrating from Artery](https://github.com/CoreyRo/Aorta/blob/main/docs/INSTALL.md#migrate-from-artery)

## Install Sinus

**Choose the route that matches what you have.**

| Available to you | Next step |
| :--- | :--- |
| A trusted source folder or source archive | [Build and verify](#build-and-verify) on Windows x64 or Linux x64. |
| GitHub CLI | [Clone the source](#source-checkout). |
| A verified installer, or the script and archive from the same release | [Install on Windows](#windows-user-install-with-github-cli) or [install on Linux](#linux-user-install-with-github-cli). |
| An existing Pulse or Sinus profile | Close the app, back up your profile and follow the [upgrade guide](docs/upgrades.md). |

### Source checkout

Clone into a fresh directory and [build from the repository root](#build-and-verify).

~~~sh
gh repo clone CoreyRo/Sinus
cd Sinus
~~~

### Release packages

The 0.3.0 Windows setup is prepared unsigned. Windows may display a SmartScreen warning. Compare its SHA-256 with the independently approved release digest before running setup. The following installation examples use the [published v0.2.0 files](https://github.com/CoreyRo/Sinus/releases/tag/v0.2.0). Start in an empty directory. If you receive the files directly, place the script, archive and `SHA256SUMS.txt` in that folder and skip the download command.

| Platform | Desktop installation | Files for the user install |
| :--- | :--- | :--- |
| Windows x64 | Run `Sinus-Setup-windows-x86_64.exe` and select the Start menu shortcut. | `install.ps1` and `Sinus-windows-x86_64.zip` |
| Debian or Ubuntu amd64 | Run `sudo apt install ./sinus_0.2.0_amd64.deb` from the download folder. | `install.sh` and `Sinus-linux-x86_64.tar.gz` |

Verify the files you will use against the manifest from the same release. Review the script before running it. The scripts install for your account.

**The v0.2.0 Windows installer is unsigned.** Windows may display a warning. Download only from the official release and compare the file’s SHA-256 with its entry in `SHA256SUMS.txt` before running it. A checksum verifies file integrity but does not authenticate the publisher. You can also use the portable ZIP or [build from source](#build-on-windows).

### Windows user install with GitHub CLI

Install the [Microsoft Visual C++ v14 Redistributable for x64](https://aka.ms/vc14/vc_redist.x64.exe) first. Open PowerShell 7. For the setup wizard, check the installer with `Get-FileHash -Algorithm SHA256 .\\Sinus-Setup-windows-x86_64.exe`. For the archive route, follow these steps.

~~~powershell
$files = 'install.ps1', 'Sinus-windows-x86_64.zip'
gh release download v0.2.0 --repo CoreyRo/Sinus -p install.ps1 -p Sinus-windows-x86_64.zip -p SHA256SUMS.txt
if ($LASTEXITCODE) { throw 'Release download failed.' }
foreach ($file in $files) {
    $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
    $pattern = '^([0-9a-fA-F]{64}) +\*?' + [regex]::Escape($file) + '$'
    $entries = @(Select-String -Path SHA256SUMS.txt -Pattern $pattern)
    if ($entries.Count -ne 1 -or $entries[0].Matches[0].Groups[1].Value -ne $hash) {
        throw "Checksum verification failed for $file."
    }
}
~~~

After both checks pass, review `install.ps1`, then run this block. If Windows blocks the verified file, follow your organization’s script policy.

~~~powershell
pwsh -NoProfile -File .\install.ps1 -Local . -Shortcut
if ($LASTEXITCODE) { throw 'Installation failed.' }
$app = "$env:LOCALAPPDATA\Programs\Sinus"
Start-Process -FilePath "$app\Sinus.exe" -WorkingDirectory $app
~~~

### Linux user install with GitHub CLI

Use a Linux desktop with Vulkan support. Ubuntu 24.04 is the reference environment. For a Debian package, compare `sha256sum sinus_0.2.0_amd64.deb` with the release manifest. For the archive route, run this block.

~~~sh
(
    set -eu
    gh release download v0.2.0 --repo CoreyRo/Sinus \
        -p install.sh -p Sinus-linux-x86_64.tar.gz -p SHA256SUMS.txt
    for file in install.sh Sinus-linux-x86_64.tar.gz; do
        expected=$(awk -v f="$file" '$2 == f { print $1; n++ } END { if (n != 1) exit 1 }' SHA256SUMS.txt)
        printf '%s  %s\n' "$expected" "$file" | sha256sum --check -
    done
)
~~~

After both checks pass, review `install.sh`, then install and launch.

~~~sh
sh ./install.sh --local . && "$HOME/.local/bin/sinus"
~~~

<details>
<summary>Runtime packages for a minimal Ubuntu desktop</summary>

~~~sh
sudo apt install libvulkan1 libwayland-client0 libxcb1 libxcb-randr0 libxkbcommon0 libfreetype6 libharfbuzz0b libfontconfig1 libdbus-1-3 fonts-dejavu-core xdg-utils curl at-spi2-core libatk-bridge2.0-0t64 libatk1.0-0t64
~~~

For assistive controls on the Ubuntu 24.04 desktop, keep `lib/libsinus-atspi.so` beside the portable installation in its original `lib` folder. The bridge uses the desktop AT-SPI service provided by `at-spi2-core` and the two ATK runtime libraries above.

</details>

### Instructions for a coding agent

> Install Sinus for my account using the platform and release tag I specify. Confirm the OS and CPU, verify the matching installer and archive against the release checksums and inspect the script. Preserve my projects, worktrees, profile and credentials. Run `./Sinus.exe --agent-help worktree` on Windows or `./sinus --agent-help worktree` on Linux from the installed folder. Report the executable path, release tag and first matching topic. If the release is unavailable, stop and tell me what is missing.

### Check for updates in Sinus

Choose **Help → Check for updates** to compare versions with public stable releases. This manual check runs without authentication. Save your work, close Sinus and repeat the same installation method with the verified files for the new version. [Upgrade from Pulse or Sinus](docs/upgrades.md)

### Uninstall

Close Sinus and wait for active jobs to finish. [Back up your profile](#data-locations) first. Keep your project folders, provider credentials and any worktrees you still need.

| Installation | How to remove it |
| :--- | :--- |
| Windows setup wizard | Open **Settings → Apps → Installed apps**, find **Sinus** and choose **Uninstall**. |
| Windows script | In Explorer, check that `%LOCALAPPDATA%\Programs\Sinus` contains `.sinus-installed`. Remove that program folder and its matching Sinus shortcut from the Start menu. |
| Debian package | Check `dpkg -s sinus`, then run `sudo apt remove sinus`. |
| Linux script | Check for `~/.local/opt/sinus/.sinus-installed`. Remove that program directory and the launcher `~/.local/bin/sinus` plus `sinus.desktop` in the applications folder under `XDG_DATA_HOME` or `~/.local/share`. Check the installer marker in each launcher first. |
| Source build | Keep your checkout and remove only the build output you created. |

## Install agents

A harness is the local program Sinus starts for an agent. Install the ones you want under your desktop account. Review the [installer commands](docs/accounts.md) first. Sign in from a terminal, then restart Sinus and open **View → Toolchains**. Detection confirms that Sinus found the executable. Check authentication and model access with the CLI itself.

| Agent | Windows PowerShell | Linux | Sign in |
| :--- | :--- | :--- | :--- |
| [Codex](https://github.com/openai/codex#installation) | `irm https://chatgpt.com/codex/install.ps1 \| iex` | `curl -fsSL https://chatgpt.com/codex/install.sh \| sh` | `codex login` |
| [Claude Code](https://code.claude.com/docs/en/setup) | `irm https://claude.ai/install.ps1 \| iex` | `curl -fsSL https://claude.ai/install.sh \| bash` | `claude auth login` |
| [Grok Build](https://docs.grok.com/build/overview) | `irm https://x.ai/cli/install.ps1 \| iex` | `curl -fsSL https://x.ai/cli/unified/install.sh \| bash` | `grok` |

For a first live test, use a trusted folder and a single participant. Check the account and usage policy before involving more participants. [Accounts and provider billing](docs/accounts.md) · [Troubleshooting](docs/help.md#troubleshooting)

### Connect an agent

| Harness | How the conversation continues | Initial tool policy |
| :--- | :--- | :--- |
| Codex | Resumes the returned thread ID | Read access |
| Claude Code and Grok | Each keeps a separate session ID | Plan mode |
| Cursor | Uses the legacy `cursor-agent` interface | Ask mode |
| GitHub Copilot | Reuses the session ID | View tools |
| OpenCode | Resumes the session returned by the CLI | Plan agent |
| Pi | Reuses a session per thread | Read, search and list files |
| Devin | Receives recent messages with each question | Ask mode |

Each CLI controls how it enforces these requests. See the [agent permission matrix](docs/harnesses.md#check-built-in-adapter-behavior-offline) for exact arguments and coverage. [Aorta](#use-aorta-for-a-blood-project) runs in its own interactive tab.

<details>
<summary><strong>Connect your own CLI or coding harness</strong></summary>

Choose a trusted executable that accepts one question and prints its answer before exiting. In [your profile](#data-locations), create `harnesses.json` as a JSON array. Replace the example path and arguments with the actual CLI contract. Use `{prompt}` exactly once.

~~~json
[
  {
    "name": "Project reviewer",
    "executable": "/opt/team/bin/reviewer",
    "args": ["ask", "{prompt}"]
  }
]
~~~

On Windows, use an absolute executable path such as `C:\\Tools\\reviewer.exe` in JSON. Restart Sinus, open **Agents** and enable the new entry. A custom harness receives recent context on each call. [Custom harness guide](docs/harnesses.md#configure-a-harness)

</details>

**Build a portable agent workflow.** In **View → Harness Studio**, connect a prompt, a model and an approval step. Try the [offline walkthrough](docs/harness-studio/guide.md#run-the-examples-offline), then use `sinus-harness` to [run a Markdown lookup with local permission](docs/harness-studio/guide.md#run-a-live-graph) or [share a standalone MCP server](docs/harness-studio/guide.md#export-a-standalone-bundle).

![Harness Studio inspector showing a Markdown lookup tool with both its text and approval connections from the same approval step](docs/harness-studio/inspector.png)

## Pick a model

**Your CLI and account.** Choose a model beside the composer and set the effort for that agent. **CLI default** lets the provider choose. Sinus remembers each selection in the thread. [Supported model controls](docs/help.md#choose-a-provider-model-and-effort)

**Local inference.** Start Ollama on `127.0.0.1:11434` and open **View → Models → Installed**. Choose **New chat** beside a model to start a thread with only that local model. To add one, pull an explicit Ollama tag or review a GGUF file from Hugging Face and confirm the import. Searches and downloads use the network. [Storage, permissions and removal](docs/help.md#chat-with-a-local-model)

**Usage.** Open **View → Usage**. Choose **Refresh limits** for Codex. Claude windows appear when its CLI reports them. Treat costs as estimates and use the latest cumulative Claude session report. [Interpret usage](docs/help.md#check-usage-and-limits)

**Voice.** Use the [microphone](docs/help.md#dictate-a-prompt) to make an editable draft. Windows recognizes one phrase locally. Linux records six seconds for whisper.cpp. For Codex, Grok or OpenCode, the matching API key also enables an explicit choice to upload six seconds to the named service. Fees can apply.

## Work with GitHub

Run `gh auth login`, then `gh auth status`. Open **View → GitHub** to review issues and pull requests. Choose **Preview change** to check the repository, recipient and message before confirming an action. [GitHub guide](docs/help.md#github)

## Extensions and appearance

Choose **Extensions → Installed → Skills** for local instructions. In Serum, review [Open VSX](docs/help.md#browse-open-vsx) packages and inspect the [VS Code compatibility matrix](docs/vscode-compatibility.md) before importing an extension. A reviewed sequence of up to eight JavaScript commands shares one Node.js activation for up to 30 seconds. It requires Node.js 22.5 or newer and can access open tabs, including unsaved edits. A command can propose a local panel with buttons that show or hide text. Review the markup in Serum before opening it. A [browser-only command](docs/vscode-compatibility.md#browser-only-commands) has a separate source review and can display a message or a simple panel. [Write a Plasma extension](docs/plasma-extensions.md) · [Starter manifest](examples/plasma-starter/plasma.json)

The marketplace screenshots use demo extensions and widgets. Browse the available collection, manage installed extensions, or review a widget's permissions and preview before installing it.

![Extension marketplace Browse tab showing a responsive grid of demo extensions](docs/marketplace-browse.png)

<details>
<summary>Manage installed extensions and review a widget before installing it</summary>

![Installed tab with actions to preview, activate, roll back, update or uninstall an extension](docs/marketplace-installed.png)

![Build health widget review showing display-only permissions, a coverage preview and the install button](docs/marketplace-widget-review.png)

</details>

Under **Extensions → Fonts**, choose an available static face. Switch back to Montserrat before removing a private download from the cache. **Edit → Preferences** controls editor size, indentation, visible whitespace and ligatures. [Appearance guide](docs/help.md#extensions-and-appearance)

## Offline CLI

Run these commands from the folder containing the executable. They work without an agent account. The guide searches local documentation and the log reads recent events. Neither command starts a model or a schedule.

| Task | Windows PowerShell | Linux |
| :--- | :--- | :--- |
| List topics | `./Sinus.exe --agent-help` | `./sinus --agent-help` |
| Find a workflow | `./Sinus.exe --agent-help worktree` | `./sinus --agent-help worktree` |
| Inspect recent activity | `./Sinus.exe --agent-log --limit 10` | `./sinus --agent-log --limit 10` |
| Trace an attempt | `./Sinus.exe --agent-log --id 73 --run 2` | `./sinus --agent-log --id 73 --run 2` |

[Guide JSON](docs/agent-help.json) · [Log fields and filters](docs/diagnostics.md)

Use the [Command Center agent guide](docs/command-center.md) to discover dashboards, update cards and metrics, and give a thread standing instructions.

![Command Center with the Field release operations board, global templates, layout import and workspace history options](docs/command-center-templates.png)

### Ask a coding agent to inspect a project

> From the Sinus program folder, run `./Sinus.exe --agent-help worktree` on Windows or `./sinus --agent-help worktree` on Linux. Read the matching instructions, run `git worktree list` in the project and tell me which checkout Serum uses and where my agent works. Report both paths and the current branches. Leave the files intact.

## Data locations

| Platform | Profile |
| :--- | :--- |
| Windows | `%LOCALAPPDATA%\Pulse` |
| Linux | `$XDG_DATA_HOME/pulse` with an absolute data path, otherwise `~/.local/share/pulse` |

Close Sinus before copying the profile. Keep the Pulse folder name during upgrades. `pulse-history.json` stores conversation text, project paths, sessions, schedules and Space items. `editor-drafts.json` contains unsaved text and original file versions. Both are plain text. Removing a conversation leaves the CLI’s own records in place. [Privacy and local files](docs/help.md#privacy-and-local-files)

Use one Sinus instance per profile. Trusted language servers, build commands and extensions run with your permissions. Prompts can appear in process arguments and providers can receive project context or bill your account. Check pinned files and drafts for secrets before sending.

## Build and verify

GitHub Actions builds and tests Sinus on GitHub-hosted [Windows](.github/workflows/build.yml) and [Ubuntu](.github/workflows/linux.yml) runners for pushes to `main` and pull requests targeting `main`.

[main.blood](main.blood) starts Sinus. The [feature folders](src/) share the `pulse` namespace and keep each implementation beside its `*_tests.blood` files. Add new application code under `src/<feature>/` so the native host includes it on both platforms. The [Serum core](docs/serum-core.md) remains a separate package.

Start in a trusted [source checkout](#source-checkout) or the extracted Sinus source folder. Use [Blood 0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30) with [package.lock](package.lock). [Build setup](docs/runners.md) lists the pinned archives and checksums. Node.js 20 or newer and Git stage the native Blood host locally for both platforms. For an offline build, extract the matching Blood source archive and set `SINUS_BLOOD_SOURCE` to its root. The extracted Sinus source ZIP includes the pinned scoped filesystem library, so it can skip `blood pkg fetch` when used with the matching Blood source archive. A fresh Git checkout must first run `blood pkg fetch --frozen` to populate the dependency cache. [Host overlay sources and checksums](vendor/blood-host/README.md) [Blood 0.0.30 migration and platform checks](docs/blood-compatibility.md)

### Build on Windows

Use PowerShell 7 in an x64 Visual Studio developer environment with the C++ build tools, Windows SDK and LLVM available. Follow the [Windows bootstrap guide for Blood](https://github.com/anomalyco/blood/blob/v0.0.30/docs/windows-bootstrap.md) and [Aorta build instructions](docs/runners.md#windows-provisioning). Run these commands at the repository root. They locate Aorta in the checkout, the user installation, the migrated Artery folder or PATH. The checks require Aorta 0.3.2 and the same Blood compiler on PATH.

~~~powershell
$env:AORTA_NO_UPDATE_CHECK = '1'
$candidates = @(
    ".agents/skills/aorta/aorta.exe"
    "$env:LOCALAPPDATA\Programs\Aorta\aorta.exe"
    "$env:LOCALAPPDATA\Programs\Artery\aorta.exe"
    (Get-Command aorta.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source)
)
$H = $candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 1
if (!$H) { throw 'Install Aorta 0.3.2 for this account or add its verified installation to PATH.' }
$H = (Resolve-Path -LiteralPath $H).Path
$doctor = & $H doctor | ConvertFrom-Json -ErrorAction Stop
if ($LASTEXITCODE -ne 0 -or $doctor.ok -isnot [bool] -or !$doctor.ok -or $doctor.aorta -cne '0.3.2' -or
    $doctor.version -cnotmatch '^blood 0\.0\.30(?:\s|$)') { throw 'Expected Aorta 0.3.2 with Blood 0.0.30.' }
if ((Get-Command blood.exe -CommandType Application -ErrorAction Stop).Source -ne $doctor.executable) {
    throw 'Aorta and PATH must select the same Blood compiler.'
}
& $doctor.executable pkg fetch
if ($LASTEXITCODE) { throw 'Dependency setup failed.' }
$env:BLOOD_BIN = $doctor.executable
$finish = node vendor/blood-host/build.cjs finish $H | ConvertFrom-Json -ErrorAction Stop
$finish | ConvertTo-Json -Depth 8
if ($LASTEXITCODE -ne 0 -or $finish.ok -isnot [bool] -or !$finish.ok -or
    ($finish.stages.name -join ',') -cne 'check,lint,test' -or
    @($finish.stages | Where-Object { $_.ok -isnot [bool] -or !$_.ok -or $_.status -ne 0 }).Count -gt 0 -or
    $finish.stages[-1].counts.passed -lt 1) { throw 'Aorta verification failed.' }
./Build-Windows.ps1
~~~

~~~powershell
if ($LASTEXITCODE) { throw 'Build failed.' }
./Sinus.exe
~~~

Use `node vendor/blood-host/build.cjs test -k "test substring"` for a focused check. [Build policy](AGENTS.md) · [Windows build script](Build-Windows.ps1) · [Icon generation](Set-SinusIcon.ps1)

### Build on Linux

Use Ubuntu 24.04 on x86_64 with Clang and LLD 19 and wgpu native 29.0.1.1. Follow [Linux provisioning](docs/runners.md#linux-provisioning) to install dependencies and verify downloads. Set `WGPU_PREFIX` to the unpacked directory containing `include/webgpu`, `lib` and both upstream licenses. Install the matching headers in a dedicated build environment. Stop if a check fails.

~~~bash
set -eu
export BLOOD_CC=clang-19
blood pkg fetch
node vendor/blood-host/build.cjs verify
sudo install -Dm644 -t /usr/local/include/webgpu "$WGPU_PREFIX"/include/webgpu/{webgpu,wgpu}.h
bash Build-Linux.sh
./sinus
~~~

[Linux build script](Build-Linux.sh) · [Linux CI](.github/workflows/linux.yml) · [Windows CI](.github/workflows/build.yml)

### Package a release

Package a verified build from the repository root. The scripts write their output to `dist`. Windows packaging needs Inno Setup. Debian packaging needs `dpkg-deb`.

~~~powershell
./scripts/package-windows.ps1 -SkipBuild
./scripts/package-inno.ps1 -Version 0.3.0
~~~

~~~bash
bash scripts/package-linux.sh && bash scripts/package-deb.sh
~~~

From the [v0.2.0 release](https://github.com/CoreyRo/Sinus/releases/tag/v0.2.0), download `Sinus-0.2.0-source.zip`, `Blood-0.0.28-source.zip` and `wgpu-native-29.0.1.1-source.tar.gz` with `SHA256SUMS.txt` from the same release. Verify the digests before extraction. The Sinus archive contains both platform builds and installer sources. The Blood archive includes its package sources. Follow `SINUS-SOURCE.md` and compare `SINUS-package.lock` with `package.lock`. The graphics archive includes Rust dependencies and `SINUS-BUILD.txt`. Use Blood 0.0.28 for that release archive.

[Release audit](scripts/verify-release.ps1) · [Build setup](docs/runners.md)

### Blood security scans

The [Blood scan workflow](https://github.com/CoreyRo/Sinus/actions/workflows/blood-scan.yml) runs Blood Scanner 0.20.2 on pull requests and pushes to `main`. The live badge shows the latest result on `main`. See the [local report](docs/blood-scan.md) for the recorded scan and reproduction steps.

The build scripts also pin Blood Scanner 0.20.2. Run `./scripts/scan-blood.ps1` on Windows or `bash scripts/scan-blood.sh` on Linux. For an offline Linux scan set `BLOOD_SCANNER_BIN` to the absolute path of the verified scanner. The gate blocks critical and high findings, scanner errors and incomplete required coverage. [Scanner setup](docs/runners.md#blood-scanner) · [Report a vulnerability](SECURITY.md)

## Current limits

Main chat displays the latest turn first. Progress depends on the adapter. Standard CLI turns have a five minute time budget. Aorta handles interactive approvals in its own terminal. Automated fixtures do not establish live behavior with authenticated providers or physical devices.

## Support development

Sinus and Serum are free to use. If they helped you track down a bug, you can [buy me a coffee on Ko-fi](https://ko-fi.com/coreyro). Every feature is available either way.

## License

Copyright © 2026 Corey Rodems. Sinus and Serum IDE are licensed under the [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`). See [notices for bundled components](THIRD_PARTY_NOTICES.md) and [trademarks](TRADEMARKS.md) for use of the Sinus and Serum IDE names and logos.

Choose **Continue** to open Sinus or **Exit** to quit at the first license notice. It adds no terms. Sinus records the acknowledgment locally in `agreement.txt`. Choose **Help → License and source** to review the license and find the corresponding source. [First launch](docs/help.md#license-and-first-launch)
