# Sinus build prerequisites

## Windows provisioning

1. Install Git, PowerShell 7.4 or newer, Node.js 22, LLVM under `C:\Program Files\LLVM`, Visual Studio C++ x64 build tools and Windows SDK, and Inno Setup 6.3 or newer. Make `ISCC.exe` available to the build account. Install the [Microsoft Visual C++ v14 Redistributable (x64)](https://aka.ms/vc14/vc_redist.x64.exe) on the runner for the installation smoke test. Windows packages use the system runtime and exclude `VCRUNTIME140.dll`.
2. Download the full Blood Windows archive from the upstream release in the table below. Compare `Get-FileHash -Algorithm SHA256` with the pinned digest, extract the complete distribution and put its `bin` directory on the runner account's PATH. Keep the bundled standard store and guides.
3. Under the **runner's user account**, install Aorta 0.3.0 using its verified user installer. Verify the official ZIP against the checksum manifest from the same release before running `Install-User.ps1`. The workflow checks the user installation, the migrated `%LOCALAPPDATA%\Programs\Artery\aorta.exe` and the runner account’s PATH, in that order. [Aorta installation guide](https://github.com/CoreyRo/Aorta/blob/main/docs/INSTALL.md)
4. From a fresh PowerShell session under that account, use the executable discovery and doctor checks in the [Windows workflow](../.github/workflows/build.yml). Confirm Aorta reports version 0.3.0, Blood reports 0.0.28, and the compiler path matches the runner’s PATH. CI sets `AORTA_NO_UPDATE_CHECK=1`. It enters the x64 Visual Studio environment, fetches dependencies, verifies all three Aorta finish stages, then runs Node tests and both packagers.

## Linux provisioning

Install Git, GitHub CLI (`gh`), Node.js 22, PowerShell 7.4 or newer (`pwsh`), Cargo 1.91.1, curl, GNU tar and gzip on Ubuntu 24.04 x86_64. The draft job uses PowerShell to build and verify the source archives and Cargo to vendor the locked Rust dependencies. Run these checks under the runner account. The build job runs without sudo.

~~~bash
pwsh -NoProfile -Command 'if ($PSVersionTable.PSVersion -lt [version]"7.4") { exit 1 }'
gh --version
cargo --version
curl --version
tar --version
gzip --version
git --version
~~~

~~~bash
sudo apt-get update
sudo apt-get install -y curl tar gzip clang-19 lld-19 libwayland-dev libxcb1-dev libxcb-randr0-dev \
  libxkbcommon-dev libfreetype-dev libharfbuzz-dev libfontconfig-dev libdbus-1-dev libatk-bridge2.0-dev libatk1.0-dev pkg-config \
  mesa-vulkan-drivers libvulkan1 xvfb xauth xdotool dpkg-dev file unzip
~~~

Use an empty staging directory. Download and verify the Linux archives from the table, then extract Blood into a directory on the runner account's PATH. Keep the full distribution together. Set `WGPU_PREFIX` in the runner service environment to the absolute path of the unpacked wgpu-native directory. Include both upstream license files there. Install the matching headers once as an administrator. [Blood release](https://github.com/anomalyco/blood/releases/tag/v0.0.28) · [wgpu-native release](https://github.com/gfx-rs/wgpu-native/releases/tag/v29.0.1.1)

~~~bash
for license in LICENSE.MIT LICENSE.APACHE; do
  gh api -H 'Accept: application/vnd.github.raw+json' \
    "repos/gfx-rs/wgpu-native/contents/$license?ref=v29.0.1.1" > "$WGPU_PREFIX/$license"
done
sudo install -Dm644 -t /usr/local/include/webgpu "$WGPU_PREFIX"/include/webgpu/{webgpu,wgpu}.h
blood --version
~~~

| Archive | Release | SHA-256 |
| --- | --- | --- |
| `blood-0.0.28-windows-x86_64.zip` | anomalyco/blood v0.0.28 | `096ab95093b94792736121437f43f5eed7a240d14030196c126db79dd1f6aa0b` |
| `blood-0.0.28-linux-x86_64.tar.gz` | anomalyco/blood v0.0.28 | `6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b` |
| `wgpu-linux-x86_64-release.zip` | gfx-rs/wgpu-native v29.0.1.1 | `95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a` |

### Blood Scanner

Both platform workflows scan the checkout before building. Windows runs the native offline CLI. Linux uses the upstream Linux binary.

#### Windows x64

Upstream v0.16.1 publishes the Windows CLI as source. The verified native build uses upstream commit `f24dd127c9592539a07bbc48955a4d04eae55b37` and the workspace-pinned Blood **0.0.26**. Keep this compiler separate from the Blood 0.0.28 installation used to build Sinus. [Scanner source](https://github.com/hashgraph-online/blood-scanner/tree/f24dd127c9592539a07bbc48955a4d04eae55b37) · [Blood 0.0.26 release](https://github.com/anomalyco/blood/releases/tag/v0.0.26)

Run the following once from a fresh PowerShell 7.4+ x64 Visual Studio developer shell in an empty provisioning directory outside Sinus. The first fetch downloads the scanner’s three locked dependencies. The remaining build steps run offline.

~~~powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$root = (Get-Location).Path
$commit = 'f24dd127c9592539a07bbc48955a4d04eae55b37'
$lockHash = '25e6e42e4e008ff1f78a6561fc7b4b5d899936e405104d44f4c3c3bc96c4570f'
$zip = 'blood-0.0.26-windows-x86_64.zip'
curl.exe --disable --fail --location --proto '=https' --proto-redir '=https' --output $zip "https://github.com/anomalyco/blood/releases/download/v0.0.26/$zip"
if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne '99ce754484151e748bb0a02d67c5e2889c25ba56f1b1a805a28bc4d96d3f3cbb') {
    throw 'Blood compiler archive checksum mismatch.'
}
Expand-Archive -LiteralPath $zip -DestinationPath compiler
git clone --no-checkout --config core.autocrlf=false https://github.com/hashgraph-online/blood-scanner.git src
git -C src checkout --detach $commit
if ((git -C src rev-parse HEAD) -cne $commit) { throw 'Unexpected scanner source revision.' }

$env:BLOOD_CACHE_DIR = Join-Path $root 'blood-cache'
$env:BLOOD_TOOLCHAIN = 'local'
$env:BLOOD_TOOLCHAIN_AUTO = '0'
$env:BLOOD_BIN = (Resolve-Path 'compiler/bin/blood.exe').Path
Push-Location src
try {
    if ((& $env:BLOOD_BIN --version) -notmatch '^blood 0\.0\.26(?:\s|$)') { throw 'Expected Blood 0.0.26.' }
    if ((Get-FileHash package.lock).Hash -ne $lockHash) { throw 'Unexpected scanner lock.' }
    & $env:BLOOD_BIN pkg fetch
    if ((Get-FileHash package.lock).Hash -ne $lockHash) { throw 'Scanner dependency lock changed.' }
    $env:BLOOD_OFFLINE = '1'
    & $env:BLOOD_BIN pkg fetch --frozen --offline
    & $env:BLOOD_BIN build blood_scanner_cli.main --release --frozen --offline -o ../blood-scanner-windows-x86_64.exe
} finally { Pop-Location }
Get-FileHash ./blood-scanner-windows-x86_64.exe -Algorithm SHA256
~~~

Provision the verified executable outside the product checkout and set `BLOOD_SCANNER_WINDOWS_BIN` to its absolute path in the runner service environment. The launcher also accepts `blood-scanner.exe` on PATH when no explicit path is set. The reference build SHA-256 is `765b71f6bef4821a3bad644831fe7f7ba9dc49f9ee367cb81a811d0ee69059d9`. Two builds of the same source produced different executable hashes. For a separately verified build of the pinned source, the runner administrator can set `BLOOD_SCANNER_WINDOWS_SHA256` to its approved digest. Record that digest during provisioning. The job compares a private copy against the pin before running it.

Run `./scripts/scan-blood.ps1` in the Sinus checkout. The script runs the native CLI with redirected output and a clean process environment. It checks the exit code, report version, required coverage and high/critical counts before printing a status line. Run `./scripts/test-scan-blood.ps1` against the same executable to verify six disposable fixtures, including a real high-severity finding and incomplete coverage. The Windows job needs only the provisioned scanner at run time.

#### Linux x86_64

After checkout, the Linux job scans the repository locally before building. The gate uses Blood Scanner v0.16.1 for Linux x86_64, SHA-256 `3a20a30f96744bc61da290b8e9665ee694dbdd0e43f1fa9f4bfe1564fabf1670`. [Upstream release manifest](https://github.com/hashgraph-online/blood-scanner/blob/action-v0.16.1/scanner-release.json)

For a network-isolated runner, provision the [pinned executable](https://github.com/hashgraph-online/blood-scanner/releases/download/v0.16.1/blood-scanner-linux-x86_64) and set `BLOOD_SCANNER_BIN` to its absolute path in the runner service environment. The gate verifies the digest on each run. Without that variable it looks for `blood-scanner` on PATH, then downloads the pinned public asset if needed. A configured file that is missing or has the wrong digest fails the job.

~~~bash
BLOOD_SCANNER_BIN=/opt/blood-scanner/0.16.1/blood-scanner bash scripts/scan-blood.sh
~~~

Run `BLOOD_SCANNER_BIN=/opt/blood-scanner/0.16.1/blood-scanner bash scripts/test-scan-blood.sh` to check the gate against six disposable fixtures without downloading anything.

The CLI scans in a temporary environment and the job records only the outcome. Exit 1 blocks the gate, exit 3 indicates incomplete required coverage, and other nonzero exits indicate an error. To inspect private findings, run the verified executable locally with `scan . --profile default --fail-on-severity high --format json` and keep its output in a private location.

## Verify a public Windows installer

The v0.2.0 installer is unsigned. The following procedure applies to future signed installers.

Keep signing credentials off ordinary CI runners. On the authorized signing host, sign the final setup executable and regenerate its entry in `SHA256SUMS.txt`. Repeat the archive checks and collect approval for the final signed bytes and signing certificate. Use SHA-256 of the certificate itself, separate from the installer SHA-256. Obtain both approved values from the release record independently of the download.

Run the [read-only check](../scripts/verify-public-installer.ps1) in PowerShell 7 on Windows against the exact installer proposed for distribution.

~~~powershell
./scripts/verify-public-installer.ps1 -Installer ./dist/Sinus-Setup-windows-x86_64.exe -ApprovedCertificateSha256 $approvedCertificate -ApprovedInstallerSha256 $approvedInstaller
~~~

Stop on any failure.
