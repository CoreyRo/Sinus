#Requires -Version 7.4
# Archive only the committed source. A separate clean checkout can supply a local release candidate.
param(
    [string] $SourceRoot = (Split-Path -Parent $PSScriptRoot),
    [string] $Dist = (Join-Path $SourceRoot 'dist'),
    [ValidatePattern('^\d+\.\d+\.\d+$')]
    [string] $Version = '0.2.0'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$SourceRoot = (Get-Item -LiteralPath $SourceRoot).FullName
if (git -C $SourceRoot rev-parse --show-prefix) { throw 'SourceRoot must be the repository root.' }
if (git -C $SourceRoot status --porcelain --untracked-files=no) {
    throw 'Commit tracked changes or select a clean checkout with -SourceRoot.'
}

# Fail closed on tracked local data, executables, symlinks or submodules. Omitting
# such files silently could leave a source release that differs from the build.
$commit = git -C $SourceRoot rev-parse --verify HEAD
$files = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
$localNames = @(
    '.git', '.blood', '.pulse', '.ssh', '.gh', '.aws', 'store', 'dist', 'node_modules', '_work', '.vscode',
    'harnesses.json', 'pulse-history.json', '.runner', 'id_rsa', 'id_ed25519', 'pulse', 'sinus'
)
foreach ($item in git -C $SourceRoot ls-tree -r $commit) {
    if ($item -cnotmatch '^100(644|755) blob [0-9a-f]+\t([a-zA-Z0-9_./@+ -]+)$') {
        throw "Unsupported source entry: $item"
    }
    $path = $Matches[2]
    if ($path -cin @('sinus-webview', 'sinus-harness')) { throw "Unexpected helper executable in source revision: $path" }
    foreach ($part in $path.Split('/')) {
        if ($part -match '^(checkpoints\.bin|state-[0-9]+\.json|claim-[0-9]+|memory\.txt)$') {
            throw "Unexpected private session data in source revision: $path"
        }
        if ($part -in $localNames -or $part -match '^(\.env(\..*)?|\.credentials.*|editor-drafts\.json.*|credentials(\..*)?|secrets?(\..*)?)$') {
            throw "Unexpected local data in source revision: $path"
        }
    }
    if ($path -match '\.(local\.json|exe|dll|pdb|lib|exp|obj|o|a|so(\.\d+)*|dylib|zip|gz|deb|pfx|p12|key|pem|snk|user|log)$') {
        throw "Unexpected binary or local file in source revision: $path"
    }
    [void]$files.Add($path)
}
foreach ($path in @(
    'LICENSE', 'TRADEMARKS.md', 'THIRD_PARTY_NOTICES.md', 'package.blood', 'package.lock', 'main.blood',
    'Build-Linux.sh', 'Build-Windows.ps1', 'install.ps1', 'install.sh', 'scripts/package-windows.ps1',
    'scripts/package-linux.sh', 'scripts/package-inno.ps1', 'scripts/package-deb.sh',
    'scripts/stage-desktop.cjs', 'scripts/desktop-files.txt', 'scripts/add-scoped-source.ps1',
    'scripts/build-webview.cjs', 'scripts/tests/webview-package.cjs', 'vendor/sinus-webview/package.blood',
    'vendor/sinus-webview/src/main.blood', 'vendor/sinus-webview/src/tokens.blood', 'vendor/sinus-webview/src/tags.blood',
    'vendor/sinus-webview/src/attr.blood', 'vendor/sinus-webview/src/panel.blood', 'vendor/sinus-webview/src/panel_tests.blood',
    'vendor/sinus-webview/src/worker.blood', 'vendor/sinus-webview/src/worker_tests.blood',
    'vendor/sinus-webview/refresh.ps1', 'vendor/sinus-webview/LICENSE', 'vendor/sinus-webview/PROVENANCE.md',
    'scripts/package-source.ps1', 'scripts/package-blood-source.ps1', 'scripts/package-wgpu-source.sh',
    'scripts/verify-release.ps1',
    'vendor/blood-host/README.md', 'vendor/blood-host/build.cjs', 'vendor/blood-host/sources.json',
    'vendor/blood-host/atspi/bridge.c', 'vendor/blood-host/atspi/build.sh',
    'scripts/scan-blood.ps1', 'scripts/scan-blood.sh', 'scripts/test-scan-blood.ps1', 'scripts/test-scan-blood.sh',
    'workspace.blood', 'blood-resource.json', 'scripts/serum-core.lock.json', 'scripts/sync-serum-core.ps1', 'docs/serum-core.md',
    'vendor/serum/LICENSE', 'vendor/serum/package.blood', 'vendor/serum/document.blood',
    'vendor/serum/document_tests.blood', 'vendor/serum/project.blood', 'vendor/serum/explorer.blood',
    'vendor/serum/explorer_recovery_tests.blood', 'vendor/serum/merge.blood', 'vendor/serum/merge_tests.blood'
)) {
    if (!$files.Contains($path)) { throw "Missing tracked source file: $path" }
}

foreach ($path in Get-Content -LiteralPath "$SourceRoot/scripts/desktop-files.txt") {
    if (!$files.Contains($path)) { throw "Missing tracked desktop file: $path" }
}
$harnessFiles = Get-Content -LiteralPath "$PSScriptRoot/harness-source.txt"
foreach ($path in $harnessFiles) {
    if (!$files.Contains($path)) { throw "Missing tracked harness source file: $path" }
}
$overlay = Get-Content -LiteralPath "$SourceRoot/vendor/blood-host/sources.json" -Raw | ConvertFrom-Json
foreach ($patch in $overlay.patches) {
    if (!$files.Contains("vendor/blood-host/patches/$($patch.file)")) { throw "Missing tracked Blood host patch $($patch.file)" }
}

$prefix = "Sinus-$Version/"
$output = New-Item -ItemType Directory -Path $Dist -Force
$temp = Join-Path $output.FullName "$([guid]::NewGuid()).zip"
try {
    git -C $SourceRoot archive --format=zip "--prefix=$prefix" "--output=$temp" $commit
    # An export-ignore attribute must never silently remove a tracked source.
    $archive = [IO.Compression.ZipFile]::OpenRead($temp)
    try {
        foreach ($entry in $archive.Entries) {
            if (!$entry.Name) { continue }
            if (!$entry.FullName.StartsWith($prefix, [StringComparison]::Ordinal) -or
                !$files.Remove($entry.FullName.Substring($prefix.Length))) {
                throw "Unexpected source entry: $($entry.FullName)"
            }
        }
        if ($files.Count) { throw "Git omitted tracked files: $($files -join ', ')" }
    } finally { $archive.Dispose() }
    & "$PSScriptRoot/add-scoped-source.ps1" -Archive $temp -Prefix $prefix -SourceRoot $SourceRoot
    Move-Item -LiteralPath $temp -Destination (Join-Path $output.FullName "Sinus-$Version-source.zip") -Force
} finally {
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
}
