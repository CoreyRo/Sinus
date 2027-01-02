# Sinus requires the Microsoft Visual C++ v14 Redistributable (x64) on the target PC.
param([switch] $SkipBuild)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (!$SkipBuild) { & "$root\Build-Windows.ps1" }

$dist = Join-Path $root 'dist'
$name = 'Sinus-windows-x86_64.zip'
$stage = Join-Path $dist ([guid]::NewGuid().ToString())
$tempZip = "$stage.zip"
$app = Join-Path $stage 'Sinus'
New-Item -ItemType Directory -Path $app -Force | Out-Null
try {
    foreach ($item in 'Sinus.exe', 'sinus-webview.exe', 'sinus-harness.exe', 'README.md', 'LICENSE', 'TRADEMARKS.md', 'THIRD_PARTY_NOTICES.md') {
        Copy-Item -LiteralPath "$root/$item" -Destination $app
    }
    node "$PSScriptRoot/stage-desktop.cjs" $app
    if ($LASTEXITCODE -ne 0) { throw 'Failed to stage desktop files.' }
    $notices = New-Item -ItemType Directory -Force "$app/licenses/sinus-webview"
    foreach ($file in 'LICENSE', 'PROVENANCE.md') { Copy-Item -LiteralPath "$root/vendor/sinus-webview/$file" -Destination $notices.FullName }
    $manifestText = Get-Content -LiteralPath "$root/package.blood" -Raw
    if ($manifestText -cnotmatch '(?m)^\s*version:\s*"(\d+\.\d+\.\d+)"\s*$') {
        throw 'Expected a three-part version in package.blood.'
    }
    Set-Content -LiteralPath "$app/.sinus-version" -Value $Matches[1] -Encoding ascii
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = Join-Path $dist $name
    [IO.Compression.ZipFile]::CreateFromDirectory($app, $tempZip, 'Optimal', $true)
    $hash = (Get-FileHash -LiteralPath $tempZip -Algorithm SHA256).Hash.ToLowerInvariant()
    Move-Item -LiteralPath $tempZip -Destination $zip -Force
    $manifest = Join-Path $dist 'SHA256SUMS.txt'
    $checksums = @()
    if (Test-Path -LiteralPath $manifest) {
        $pattern = '\s+\*?' + [regex]::Escape($name) + '$'
        $checksums = @(Get-Content -LiteralPath $manifest | Where-Object { $_ -notmatch $pattern })
    }
    $checksums += "$hash  $name"
    $checksums | Set-Content -LiteralPath $manifest -Encoding ASCII
    Write-Output $zip
} finally {
    Remove-Item -LiteralPath $stage -Recurse -Force
    Remove-Item -LiteralPath $tempZip -Force -ErrorAction SilentlyContinue
}
