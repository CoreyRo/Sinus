# Sinus build prerequisites

GitHub hosts all three workflows. The [build workflow](../.github/workflows/build.yml) runs on pushes to `main` and pull requests targeting `main`. It uses `windows-2022` for Windows and calls the [Linux workflow](../.github/workflows/linux.yml) on `ubuntu-24.04`. The [Blood scan](../.github/workflows/blood-scan.yml) runs on `ubuntu-24.04` for every pull request and push to `main`.

To prepare a draft release, a maintainer runs the build workflow manually on `main` with `draft_release` enabled. Both platform builds must pass before the release jobs run. Use the steps below to reproduce the builds locally.

## Windows provisioning

1. Install Git, PowerShell 7.4 or newer, Node.js 22, LLVM under `C:\Program Files\LLVM`, Visual Studio C++ x64 build tools and Windows SDK, and Inno Setup 6.3 or newer. Make `ISCC.exe` available to the build account. Install the [Microsoft Visual C++ v14 Redistributable (x64)](https://aka.ms/vc14/vc_redist.x64.exe) locally for the installation smoke test. Windows packages use the system runtime and exclude `VCRUNTIME140.dll`.
2. Download the full Blood Windows archive from the upstream release in the table below. Compare `Get-FileHash -Algorithm SHA256` with the pinned digest, extract the complete distribution and put its `bin` directory on your PATH. Keep the bundled standard store and guides.
3. Build Aorta 0.3.2 from a trusted [Aorta checkout](https://github.com/CoreyRo/Aorta/tree/4f20725f862f2251c149de2a36f73a635f0ef08a) with Blood 0.0.30. In a Visual Studio x64 developer shell, set `$env:BLOOD_BIN` to the absolute path of `blood.exe` and `$env:BLOOD_CC` to the absolute path of `clang.exe`. Run `./Build.ps1` at the Aorta root and add the resulting `bin` directory to PATH. If an older installation takes precedence, use the checkout-local `.agents/skills/aorta/aorta.exe` in Sinus.
4. In the same PowerShell session, run the [Windows discovery and doctor checks](../README.md#build-on-windows). Confirm that Aorta reports version 0.3.2, Blood reports 0.0.30 and the compiler path matches your installation.

## Linux provisioning

Install Git, GitHub CLI (`gh`), Node.js 22, PowerShell 7.4 or newer (`pwsh`), Cargo 1.91.1, curl, GNU tar and gzip on Ubuntu 24.04 x86_64. The draft job uses PowerShell to build and verify the source archives and Cargo to vendor the locked Rust dependencies.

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

Use an empty staging directory. Download and verify the Linux archives from the table, then extract Blood into a directory on your PATH. Keep the full distribution together. Set `WGPU_PREFIX` in your shell to the absolute path of the unpacked wgpu-native directory. Include both upstream license files there. Install the matching headers once as an administrator. [Blood release](https://github.com/anomalyco/blood/releases/tag/v0.0.30) · [wgpu-native release](https://github.com/gfx-rs/wgpu-native/releases/tag/v29.0.1.1)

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
| `blood-0.0.30-windows-x86_64.zip` | anomalyco/blood v0.0.30 | `cd2afe5aeeb4a63d72cf7800b27bb349a99b069ddbae7592852778dbf9fddbec` |
| `blood-0.0.30-linux-x86_64.tar.gz` | anomalyco/blood v0.0.30 | `634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab` |
| `wgpu-linux-x86_64-release.zip` | gfx-rs/wgpu-native v29.0.1.1 | `95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a` |

### Blood Scanner

The [hosted scan](../.github/workflows/blood-scan.yml) and local scripts use Blood Scanner 0.20.2. The hosted gate requires a score of at least 90 and blocks high or critical findings. It enables the signed known-problems feed for informational matches.

#### Windows x64

Build the Windows scanner from [the pinned source](https://github.com/hashgraph-online/blood-scanner/tree/d8b2338695a706e6938b6d1e37cec226255ba975) using its own [Blood 0.0.28 compiler](https://github.com/anomalyco/blood/releases/tag/v0.0.28) and a separate dependency cache. Sinus uses Blood 0.0.30.

Run the following once from a fresh PowerShell 7.4+ x64 Visual Studio developer shell in an empty provisioning directory outside Sinus. The first fetch downloads the scanner’s locked dependencies. The remaining build steps run offline.

~~~powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$root = (Get-Location).Path
$commit = 'd8b2338695a706e6938b6d1e37cec226255ba975'
$lockHash = '90a3c62a6cda62d27eb30725cc0c90411952b58992562dd2194afa5d03ca64ee'
$zip = 'blood-0.0.28-windows-x86_64.zip'
curl.exe --disable --fail --location --proto '=https' --proto-redir '=https' --output $zip "https://github.com/anomalyco/blood/releases/download/v0.0.28/$zip"
if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne '096ab95093b94792736121437f43f5eed7a240d14030196c126db79dd1f6aa0b') {
    throw 'Blood compiler archive checksum mismatch.'
}
Expand-Archive -LiteralPath $zip -DestinationPath compiler
git init -q src
git -C src config core.autocrlf false
git -C src fetch --depth 1 https://github.com/hashgraph-online/blood-scanner.git $commit
git -C src checkout --quiet --detach FETCH_HEAD
if ((git -C src rev-parse HEAD) -cne $commit) { throw 'Unexpected scanner source revision.' }

$env:BLOOD_CACHE_DIR = Join-Path $root 'blood-cache'
$env:BLOOD_TOOLCHAIN = 'local'
$env:BLOOD_TOOLCHAIN_AUTO = '0'
$env:BLOOD_BIN = (Resolve-Path 'compiler/bin/blood.exe').Path
Push-Location src
try {
    if ((& $env:BLOOD_BIN --version) -notmatch '^blood 0\.0\.28(?:\s|$)') { throw 'Expected Blood 0.0.28.' }
    if ((Get-FileHash package.lock).Hash -ne $lockHash) { throw 'Unexpected scanner lock.' }
    & $env:BLOOD_BIN pkg fetch
    if ((Get-FileHash package.lock).Hash -ne $lockHash) { throw 'Scanner dependency lock changed.' }
    $env:BLOOD_OFFLINE = '1'
    & $env:BLOOD_BIN pkg fetch --frozen --offline
    & $env:BLOOD_BIN build blood_scanner_cli.main --release --frozen --offline -o ../blood-scanner-windows-x86_64.exe
} finally { Pop-Location }
Get-FileHash ./blood-scanner-windows-x86_64.exe -Algorithm SHA256
~~~

Provision the verified executable outside the product checkout and set `BLOOD_SCANNER_WINDOWS_BIN` to its absolute path in PowerShell. The launcher also accepts `blood-scanner.exe` on PATH when no explicit path is set. The reference build SHA-256 is `5930a1faeeabd9995bb339493c1a9bb8cc969e609a6e49c73ddafad58d0f5f84`. For a separately verified build of the pinned source, set `BLOOD_SCANNER_WINDOWS_SHA256` to its approved digest. Record that digest during provisioning. The launcher compares a private copy against the pin before running it.

Run `./scripts/scan-blood.ps1` in the Sinus checkout. The script runs the native CLI with redirected output and a clean process environment. It checks the exit code, report version, required coverage and high/critical counts before printing a status line. Run `./scripts/test-scan-blood.ps1` against the same executable to verify six disposable fixtures, including a real high-severity finding and incomplete coverage.

#### Linux x86_64

The local gate uses Blood Scanner v0.20.2 for Linux x86_64, SHA-256 `4ed9dc6b03c88496964c24e12078ae9400be73bc483f4da3c7c0b6dd24a9aa89`. [Upstream release manifest](https://github.com/hashgraph-online/blood-scanner/blob/action-v0.20.2/scanner-release.json)

For an offline scan, provision the [pinned executable](https://github.com/hashgraph-online/blood-scanner/releases/download/v0.20.2/blood-scanner-linux-x86_64) and set `BLOOD_SCANNER_BIN` to its absolute path in your shell. The gate verifies the digest on each run. Without that variable it looks for `blood-scanner` on PATH, then downloads the pinned public asset if needed. A configured file that is missing or has the wrong digest fails the scan.

~~~bash
BLOOD_SCANNER_BIN=/opt/blood-scanner/0.20.2/blood-scanner bash scripts/scan-blood.sh
~~~

Run `BLOOD_SCANNER_BIN=/opt/blood-scanner/0.20.2/blood-scanner bash scripts/test-scan-blood.sh` to check the gate against six disposable fixtures without downloading anything.

The CLI scans in a temporary environment and the script records only the outcome. Exit 1 blocks the gate, exit 3 indicates incomplete required coverage, and other nonzero exits indicate an error. To inspect private findings, run the verified executable locally with `scan . --profile default --fail-on-severity high --format json` and keep its output in a private location.

## Verify a public Windows installer

The published v0.2.0 installer and the planned v0.3.0 Windows setup are unsigned. Windows may display a SmartScreen warning. Record the candidate setup digest in the approval record independently of the download. With explicit unsigned approval, run the following command against the exact file proposed for distribution. It checks the digest, unsigned status, setup identity and embedded version. The digest establishes file integrity. Publisher identity and publication approval require independent evidence.

~~~powershell
./scripts/verify-public-installer.ps1 -Installer ./dist/Sinus-Setup-windows-x86_64.exe -AllowUnsigned -ExpectedVersion 0.3.0 -ApprovedInstallerSha256 $approvedInstaller
~~~

For a signed installer, use the default verification mode below.

Keep signing credentials off ordinary CI runners. On the authorized signing host, sign the final setup executable and regenerate its entry in `SHA256SUMS.txt`. Repeat the archive checks and collect approval for the final signed bytes and signing certificate. Use SHA-256 of the certificate itself, separate from the installer SHA-256. Obtain both approved values from the release record independently of the download.

Run the [read-only check](../scripts/verify-public-installer.ps1) in PowerShell 7 on Windows against the exact installer proposed for distribution.

~~~powershell
./scripts/verify-public-installer.ps1 -Installer ./dist/Sinus-Setup-windows-x86_64.exe -ApprovedCertificateSha256 $approvedCertificate -ApprovedInstallerSha256 $approvedInstaller
~~~

Stop on any failure.
