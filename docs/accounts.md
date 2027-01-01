# Install and sign in to Sinus agents

Install each CLI you want to use and sign in from a terminal under the same OS account that runs Sinus. Leave **Project folder** blank to try the demo without an account.

## Choose credentials for a conversation

In the conversation header, choose **Manage agents** to open **Local agents**. Enable the agent, then choose a route beneath its name. **CLI default** lets the installed CLI use its current credentials. Each new conversation starts with that default. Forks and delegated child conversations inherit their parent's choices. Finish the current turn before changing a route.

| Agent | CLI login | API |
|---|---|---|
| Claude | Checks the installed Claude Code CLI for an active paid, first-party Claude account. Enabled usage credits can still incur charges. | **API key** checks that Claude Code reports first-party API key authentication. Anthropic bills this separately. |
| Codex | Checks the installed Codex CLI for a ChatGPT login and blocks known credential overrides. Account limits apply. | **API key** uses a confirmed OpenAI API key route with the installed Codex CLI. API usage is billed separately. |
| Grok | **CLI login · billing unverified** checks the local Grok CLI for an authenticated session. Grok can still select model-specific credentials. | **xAI API** sends a direct text request using `XAI_API_KEY`. It sends the prompt, relevant conversation history, attached context and selected skill instructions. The direct route has no CLI tools and uses xAI API billing. |
| Cursor | Checks the installed `cursor-agent` for a signed-in account and stops on known key or token overrides. The Cursor plan can include metered usage. | **API key · billing unverified** requires a nonblank `CURSOR_API_KEY` and stops on known conflicting overrides. The CLI decides which credentials it uses, and usage charges can apply. |

Set up credentials through the provider's own CLI or environment. The picker stores the route name. A failed check stops that agent's turn. The provider's billing dashboard is the authoritative record of charges. [Claude usage credits](https://code.claude.com/docs/en/costs#add-usage-credits-to-your-subscription)

## Install the CLI

Choose the agents you want. Use PowerShell for the Windows commands and your usual terminal for the Linux commands.

| Agent | Windows | Linux |
| --- | --- | --- |
| Codex | `irm https://chatgpt.com/codex/install.ps1 \| iex` | `curl -fsSL https://chatgpt.com/codex/install.sh \| sh`. [Codex installation](https://github.com/openai/codex#installation) |
| Claude Code | `irm https://claude.ai/install.ps1 \| iex` | `curl -fsSL https://claude.ai/install.sh \| bash`. [Claude installation](https://code.claude.com/docs/en/setup) |
| Grok Build | `irm https://x.ai/cli/install.ps1 \| iex` | `curl -fsSL https://x.ai/cli/unified/install.sh \| bash`. [Windows installer](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/01-getting-started.md) · [Linux installer](https://docs.grok.com/build/overview) |
| Copilot | `winget install GitHub.Copilot` | `curl -fsSL https://gh.io/copilot-install \| bash`. [Copilot installation](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli) |
| Devin | `irm https://static.devin.ai/cli/setup.ps1 \| iex` | `curl -fsSL https://cli.devin.ai/install.sh \| bash`. [Devin installation](https://docs.devin.ai/cli/index) |
| Pi | Use the private-tools commands below. | `npm install -g --ignore-scripts @earendil-works/pi-coding-agent@1.12.0`. [Pi quickstart](https://docs.earendil.com/pi/latest/quickstart) |
| OpenCode | Use the private-tools commands below. | Download the OpenCode 1.19.6 CLI archive for your CPU and libc, extract `opencode` and place it in a directory on your PATH. [OpenCode 1.19.6 release](https://github.com/anomalyco/opencode/releases/tag/v1.19.6) |

## Claude Code with Claude Pro or Max

Run `claude auth login` and sign in with the Claude account that holds your subscription. Start `claude` and run `/status` to check the active account. If you want to use included usage, make sure the environment that launches Sinus has no `ANTHROPIC_API_KEY` set. Claude Code can use that key and incur separate API charges. [Claude subscription setup](https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan) · [Authentication](https://code.claude.com/docs/en/authentication)

## Codex with ChatGPT Plus or Pro

Run `codex login`, choose **Sign in with ChatGPT**, and finish in your browser using the account with your plan. Run `codex login status` to confirm ChatGPT sign-in. Choosing an OpenAI API key bills usage separately. [Codex authentication](https://developers.openai.com/codex/auth) · [ChatGPT plan coverage](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)

## Grok Build CLI

Install the official Grok Build CLI and run `grok`. Complete the first-launch browser sign-in. If the browser cannot open, run `grok login --device-auth`. Check your account for available usage. Setting `XAI_API_KEY` selects API access and can incur separate charges. [Grok Build installation and sign-in](https://docs.grok.com/build/overview)

## Check the connection

Check the CLI from the environment that launches Sinus. For Codex, run `Get-Command codex.exe -CommandType Application` in Windows PowerShell or `command -v codex` on Linux. Substitute the name of your installed agent. If only your Linux interactive shell has the updated PATH, start Sinus from that shell. Restart Sinus after changing PATH or environment variables. Enter an existing **Project folder**, choose one signed-in agent and send a short message. Keep keys and sign-in codes out of chat history.

## Optional local agents

Make the CLI available on PATH, sign in from your terminal and restart Sinus. Open **Agents** in each chat to choose which agents participate in that thread.

- **Cursor** requires the legacy `cursor-agent.exe` on Windows or `cursor-agent` on Linux. Current Cursor installation instructions point to Grok Build. Select Grok in Sinus if your installer supplies `grok`. Run `cursor-agent login` and check `cursor-agent --help` for Ask mode and JSON output. Sinus supports only that combination and skips generic `agent.exe` to avoid launching an unrelated program. [Current Cursor CLI installation](https://cursor.com/docs/cli/installation)
- **GitHub Copilot** uses `copilot.exe` on Windows or `copilot` on Linux. Start `copilot`, enter `/login` and sign in with a GitHub account that has an active Copilot subscription. Organization administrators must enable CLI access for managed plans. [Install Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli) · [Sign in](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/authenticate-copilot-cli)
- **Devin** uses `devin.exe` on Windows or `devin` on Linux. Run `devin auth login` and open a trusted project folder in Sinus. Sinus sends a one-shot question with `-p` and `/ask`. Windows lacks Devin's OS-level sandbox, so use only projects you trust. [Devin setup](https://docs.devin.ai/cli/index) · [Commands](https://docs.devin.ai/cli/reference/commands) · [Sandbox limits](https://docs.devin.ai/cli/sandbox)
- **OpenCode** uses `opencode.exe` on Windows or `opencode` on Linux. Run `opencode`, use `/connect` to authenticate with OpenRouter or another provider, then use `/models` to find the exact `provider/model` ID for Sinus. The selected provider controls billing and model access. [Connect a provider](https://opencode.ai/docs/providers/) · [Choose a model](https://opencode.ai/docs/models/)
- **Pi** uses `pi` on Linux or the private Node runtime below on Windows. Start Pi, enter `/login` and select your provider. Use `pi --list-models` on Linux to see available models. [Pi quickstart](https://docs.earendil.com/pi/latest/quickstart)

## Sinus private tools on Windows x64

Sinus looks for a private copy of Pi and OpenCode before trying pi.exe and opencode.exe on PATH. The installed Pi CLI supports named sessions. A standalone npm .cmd shim is insufficient. The following setup keeps the tools and Node runtime local to Sinus.

~~~powershell
$tools = Join-Path $env:LOCALAPPDATA 'Pulse/tools'
npm install --prefix $tools --ignore-scripts --no-audit --no-fund @earendil-works/pi-coding-agent@1.12.0 opencode-windows-x64@1.19.6 node-win-x64@24.15.0
& "$tools/node_modules/node-win-x64/bin/node.exe" "$tools/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js" --list-models
& "$tools/node_modules/opencode-windows-x64/bin/opencode.exe" models
~~~

Open either CLI interactively to manage provider access. Use /login in Pi and /connect in OpenCode. Sinus reads model names from their listing commands. Selecting a model does not check whether the account can use it.
