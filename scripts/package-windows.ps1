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
    $required = @(
        'assets\Aorta-Icon-coral-64x64.png', 'assets\Aorta-Logo-coral-860x256.png',
        'Sinus.exe', 'sinus-webview.exe', 'sinus-harness.exe', 'assets\Sinus.ico', 'assets\Sinus.svg', 'assets\Serum.svg', 'assets\Serum-icon.svg', 'assets\Orbit.svg', 'assets\compat\host.cjs', 'assets\compat\api.cjs', 'assets\compat\types.cjs', 'docs\help.md',
        'fonts\google\Montserrat\Regular.ttf', 'fonts\google\Montserrat\SemiBold.ttf', 'fonts\google\Montserrat\Bold.ttf', 'fonts\google\Montserrat\OFL.txt',
        'fonts\google\FiraCode\Regular.ttf', 'fonts\google\FiraCode\OFL.txt',
        'fonts\google\FiraMono\Regular.ttf', 'fonts\google\FiraMono\OFL.txt',
        'fonts\google\Kripa\Regular.ttf', 'fonts\google\Kripa\OFL.txt'
    )
    foreach ($file in $required) {
        if (!(Test-Path -LiteralPath "$root\$file" -PathType Leaf)) { throw "Missing $file" }
    }
    foreach ($item in 'Sinus.exe', 'sinus-webview.exe', 'sinus-harness.exe', 'README.md', 'LICENSE', 'TRADEMARKS.md', 'THIRD_PARTY_NOTICES.md', 'licenses', 'assets', 'examples') {
        Copy-Item -LiteralPath "$root\$item" -Destination $app -Recurse
    }
    # Stage only the reviewed Studio examples and schemas. Exports may contain private graph text.
    New-Item -ItemType Directory -Path "$app/docs" | Out-Null
    Get-ChildItem -LiteralPath "$root/docs" | Where-Object Name -ne 'harness-studio' | Copy-Item -Destination "$app/docs" -Recurse
    foreach ($item in Get-Content -LiteralPath "$PSScriptRoot/harness-source.txt") {
        if (!$item.StartsWith("docs/harness-studio/", [StringComparison]::Ordinal)) { continue }
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent "$app/$item") | Out-Null
        Copy-Item -LiteralPath "$root/$item" -Destination "$app/$item"
    }
    $notices = New-Item -ItemType Directory -Force "$app/licenses/sinus-webview"
    foreach ($file in 'LICENSE', 'PROVENANCE.md') { Copy-Item -LiteralPath "$root/vendor/sinus-webview/$file" -Destination $notices.FullName }
    foreach ($file in $required -like 'fonts\*') {
        $destination = Join-Path $app $file
        New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
        Copy-Item -LiteralPath "$root\$file" -Destination $destination
    }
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
