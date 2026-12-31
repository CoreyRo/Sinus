# Write a Serum extension

A local extension adds commands, color themes, or both to Serum IDE. Sinus reads a single JSON file. Its native extension engine can invoke installed command-line tools. It does not run JavaScript from VS Code extensions.

## Try the starter

1. Choose **Serum IDE → Extensions → Open folder**. Create a folder named `plasma-starter` and copy the [starter manifest](../examples/plasma-starter/plasma.json) into it as `plasma.json`. See the [folder locations](#extension-folders) below if you prefer to copy it directly.
2. Return to **Serum IDE → Extensions** and select **Reload extensions**.
3. Open a file and place the caret where you want a reminder. Run **Insert todo** to insert `// TODO: ` at that position. Try **Dusk** to see the starter colors.
4. Edit the local copy, save it as UTF-8 and select **Reload** again. To uninstall the extension, move its folder out of `extensions` and reload.

## Extension folders

| Platform | Folder containing `plasma-starter/plasma.json` |
| --- | --- |
| Windows | `%LOCALAPPDATA%\Pulse\extensions` |
| Linux | `$XDG_DATA_HOME/pulse/extensions` when `XDG_DATA_HOME` is absolute, otherwise `~/.local/share/pulse/extensions` |

On Linux, **Open folder** uses `xdg-open` from xdg-utils and `setsid` from util-linux. You can also open the directory directly in your file manager.

## Define commands

Give each command a unique `title` and one `action`. Action names are case-sensitive. Supply `text` only for `insert`.

| Action | Effect |
| --- | --- |
| `insert` | Insert literal `text` at the last caret position in the active file. Use JSON escapes such as `\n` for a newline and `\t` for a tab. |
| `save` | Save the active file. |
| `check` | Run `blood check` in the project folder. |
| `test` | Run `blood test` in the project folder. |
| `toggleChat` | Show or hide the chat pane. |
| `format` | Format the active buffer, including unsaved edits. Review **Changes** before saving. |
| `lint` | Run the linter on the saved file. Save recent edits first. |
| `suggest` | Show suggestions from open tabs and language keywords. |
| `debug` | Open the [Debug panel](help.md#debug) for the active file. Serum supports integrated debugging for Python, C, C++ and Blood. Console options depend on the target. |

## Try Format file and Lint file

**Run tool commands only in projects you trust.** Local tools can execute project configuration and plugins. Review the project’s dependencies before installing or running them.

The starter includes both commands. For a JavaScript project with a `package.json`, choose **View → Terminal** in Serum and check that the shell is in your project root. If the project already lists Prettier and ESLint, install its dependencies with the project’s usual package manager. For a new npm project, install [Prettier](https://prettier.io/docs/install) locally and follow the [ESLint setup](https://eslint.org/docs/latest/use/getting-started) prompts.

```powershell
npm install --save-dev --save-exact prettier
npm init @eslint/config@latest
```

Open a JavaScript file covered by the ESLint configuration. Run **Format file**, review **Changes**, then **Save** and run **Lint file**. The same actions are available from the IDE controls.

If a tool is missing, check that `node` is on `PATH` and that the project root contains `node_modules/prettier/bin/prettier.cjs` and `node_modules/eslint/bin/eslint.js`. Sinus invokes these files with Node.js.

## Define themes

Give each theme a unique `name` and an `author`. Set `background`, `foreground` and `accent` to six-digit hex colors such as `#FF986E`. Optionally set `sidebar` and `panel` in the same format.

## Check a manifest

Use the [JSON Schema](plasma.schema.json) in your editor or run this command from the Sinus repository root in PowerShell 7.4 or later. The schema flags misspelled fields that Sinus may silently ignore.

```powershell
Test-Json -Path examples/plasma-starter/plasma.json -SchemaFile docs/plasma.schema.json
```

Sinus checks UTF-8 byte lengths and duplicate names when you reload. If an extension is missing, check these rules.

- Place `plasma.json` directly inside a folder under the [extensions directory](#extension-folders). Sinus loads up to 64 extensions. It skips links and nested packages.
- Keep the whole file within 65,536 bytes. Include `name`, `version` and at least one entry in `commands` or `themes`. Each array holds up to 32 entries. A single invalid entry causes Sinus to skip the entire extension.
- Keep names, titles and authors within 80 bytes and versions within 32 bytes. Use nonempty labels without surrounding whitespace or control characters. Each `insert` command needs 1 to 8,192 bytes of decoded text.
- Use distinct extension names across folders. Within one extension, command titles must be unique and theme names must be unique. Sinus treats ASCII uppercase and lowercase letters as equivalent for these checks.
