# Upgrade Pulse or Sinus

Save your work, finish any running agent tasks and close Pulse and Sinus. Use the same account and installation method as before. Back up your [profile](help.md#privacy-and-local-files) and move any personal files you added to the program folder outside it. For a later Sinus update, repeat the same steps with the new release files.

Get the files for your platform from one [Sinus release](https://github.com/CoreyRo/Sinus/releases) in a fresh folder. Verify each download against `SHA256SUMS.txt` before running it. The [installation instructions](../README.md#install-sinus) include checksum commands for the scripts and archives.

## Windows x64

Install the [Microsoft Visual C++ v14 Redistributable (x64)](https://aka.ms/vc14/vc_redist.x64.exe) before upgrading. Sinus loads the runtime from Windows.

**Setup wizard.** Run `Sinus-Setup-windows-x86_64.exe` and keep the existing installation folder, even if its name includes Pulse. Setup uses the original Pulse Desktop registration to update the program in place. Select the Start menu task to create the Sinus shortcut.

**PowerShell 7.** Put `install.ps1`, `Sinus-windows-x86_64.zip` and `SHA256SUMS.txt` together. From that folder, run

~~~powershell
pwsh -NoProfile -File .\install.ps1 -Local . -Shortcut
~~~

The script installs `%LOCALAPPDATA%\Programs\Sinus\Sinus.exe` and retires the old installer-managed copy in `%LOCALAPPDATA%\Programs\Pulse`. Use `-Shortcut` for a Start menu entry.

**Returning to an earlier Windows release.** Back up `%LOCALAPPDATA%\Pulse` first. An older build may not read newer history or settings. The setup wizard checks the registered version and stops a downgrade by default. For a deliberate rollback, run the verified earlier setup from PowerShell with `./Sinus-Setup-windows-x86_64.exe /ALLOWDOWNGRADE=yes` if that build supports this check. For a PowerShell installation, use the current installer script with the earlier ZIP and its matching checksum manifest. Run `pwsh -NoProfile -File .\install.ps1 -Local . -AllowDowngrade`. Early portable builds without a version stamp cannot identify an existing newer version.

## Linux x86_64

**Shell installer.** Keep the same `HOME` and `XDG_DATA_HOME` settings. Put `install.sh`, `Sinus-linux-x86_64.tar.gz` and `SHA256SUMS.txt` together. From that folder, run as your usual desktop user

~~~sh
sh ./install.sh --local .
~~~

The script installs `~/.local/opt/sinus` and retires the managed `~/.local/opt/pulse` installation and its launchers. Open Sinus from the applications menu or run `~/.local/bin/sinus`.

**Debian or Ubuntu.** If you used Pulse, run `dpkg -s pulse` first. Check the maintainer, description and version. The Sinus package declares `Conflicts: pulse (= 0.2.0)` and `Replaces: pulse (= 0.2.0)`. Proceed with replacement only if that package is Corey Rodems’ Pulse desktop app.

From the folder containing the verified package, use the filename for your release. For version 0.2.0, run

~~~sh
sudo apt install ./sinus_0.2.0_amd64.deb
~~~

Check APT’s proposed changes before confirming. Cancel if APT proposes removing unrelated software. To reinstall the same Sinus version, use `sudo apt install --reinstall ./sinus_0.2.0_amd64.deb`. Launch `/usr/bin/sinus` as your desktop user.

## Check your profile

Open Sinus and check a familiar conversation and project. Sinus reads the existing profile in `%LOCALAPPDATA%\Pulse` on Windows or `$XDG_DATA_HOME/pulse` on Linux (default `~/.local/share/pulse`). Keep that folder under its original name. If your history looks empty, close Sinus and check the account and data path before starting a new conversation.

The first interactive launch after the license change shows a GNU AGPLv3 notice. Choose **Continue** to open Sinus or **Exit** to close it. Continuing adds no terms. Sinus saves `sinus-agpl-3.0-v1` locally in the profile’s `agreement.txt`. To see the notice again, close Sinus and remove only that file. Use **Help → License and source** at any time to find the license and corresponding source.
