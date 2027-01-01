# Blood compatibility and upgrade checks

Aorta, Serum and Sinus pin **Blood 0.0.30** in their root `workspace.blood`. Use that exact version for development. The table lists required checks. Record results separately for each revision and platform.

## Native build matrix

Run commands in order from each repository root. Follow the linked setup instructions for native dependencies. On Windows x64, use PowerShell 7 and verify that Aorta 0.3.2's `doctor` reports the intended Blood executable on PATH. Set `$H` to the absolute Aorta executable path.

| Project | Windows x64 | Linux x86_64 |
| --- | --- | --- |
| [Aorta](https://github.com/CoreyRo/Aorta/blob/main/docs/INSTALL.md#build-from-source) | `./Test.ps1` rebuilds Aorta and exercises native tests and local model fixtures. | Run `bash test-linux.sh` from a fresh Aorta checkout to build, test and package the Linux x86_64 executable. |
| [Serum](https://github.com/CoreyRo/Serum#windows-source-build) | `blood pkg fetch`, `./scripts/test-windows.ps1`, `./scripts/build-windows.ps1` | `blood pkg fetch`, `bash scripts/test-linux.sh`, `bash scripts/build-linux.sh` |
| [Sinus](../README.md#build-on-windows) | `blood pkg fetch`, `node vendor/blood-host/build.cjs finish $H`, `./Build-Windows.ps1` | `blood pkg fetch`, `node vendor/blood-host/build.cjs verify`, `node --test tests/*.test.cjs`, `bash Build-Linux.sh` |

Use the Sinus wrapper to stage the patched native host and vendored Serum. Check the Windows finish JSON for successful check, lint and test stages and a positive pass count. Run each project's scanner, packaging and install checks separately where applicable. [Sinus runner setup](runners.md) · [Linux build](../README.md#build-on-linux)

## Repeat an upgrade

Use two clean checkouts of the same trusted commit with separate stores. Run the matrix first with the committed pin and lockfile. In the second checkout, try the candidate compiler against the unchanged tree and record any pin or lock rejection before migration. A rejection at that stage leaves source compatibility unknown.

For the **0.0.29 → 0.0.30** trial, install the verified [0.0.30 release](https://github.com/anomalyco/blood/releases/tag/v0.0.30) and read its [UPGRADE.md](https://github.com/anomalyco/blood/releases/download/v0.0.30/UPGRADE.md) and API diff. Run the following in the disposable checkout on Linux with the 0.0.30 binary first on PATH. Skip the package update for a workspace without a lockfile or external dependencies.

```sh
set -eu
blood --version
BLOOD_TOOLCHAIN=local blood pkg update
BLOOD_TOOLCHAIN=local blood rewrite --to 0.0.30 --from 0.0.29
git diff
```

Review dependency revisions and migration notes. Commit the reviewed lockfile locally before repeating the preview command with `--apply` on a clean tree. Blood 0.0.30 exits 2 for live rewrites on Windows. Bring the reviewed changes back to Windows for native checks. Update compiler checksums, script pins, CI and bundled dependencies together. Verify first-party `.Blood` refs match `refs/tags/v0.0.30` and inspect any manual changes required by the notes. Re-run the matrix on the proposed revision.

For each run record the commit, OS/architecture, actual compiler version and digest, lockfile diff, stage exit codes, passed and cached tests, and build artifact digest. Mark missing dependencies, timeouts and unrun stages explicitly. Count zero tests as missing coverage. For future upgrades, compare the last supported release on its own revision with the candidate and list only measured versions as tested. [Blood #4790](https://github.com/anomalyco/blood/issues/4790) discusses latest and previous releases as a community proposal.

## Freshblood feasibility

[Freshblood at 7524b2a](https://github.com/Thorx373/freshblood/tree/7524b2aac681d416b41aec6f0ab9c3d3d274ae65) supports Linux x64/arm64 and Apple Silicon. Its installer uses a shell script. Use it only for a preliminary Linux upgrade report on trusted code. It runs package updates when a lockfile exists, applies rewrites and runs generic `blood check` and optionally `blood test`. It can accept a suite with no matching tests. Inspect the baseline and test counts even on a “safe” report. The matrix above covers native linking, lint and project-specific verification.

For an isolated trial, pin the action by full commit SHA, select an explicit target newer than the checkout pin, use `dry-run: true`, `contents: read` and checkout with `persist-credentials: false`. Dry runs still change the disposable checkout and execute code. Use an ephemeral runner without secrets. The action filters the child environment but shares the job with packages and tests. Creating a PR requires `contents: write`, `pull-requests: write` and repository permission to create PRs. Confirm downstream CI actually ran before accepting a proposed update. [Action inputs](https://github.com/Thorx373/freshblood/blob/7524b2aac681d416b41aec6f0ab9c3d3d274ae65/action.yml) · [Update logic](https://github.com/Thorx373/freshblood/blob/7524b2aac681d416b41aec6f0ab9c3d3d274ae65/src/update.mjs)
