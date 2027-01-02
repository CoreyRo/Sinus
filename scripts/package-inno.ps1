# Build the installer from the Windows ZIP and SHA256SUMS.txt produced by package-windows.ps1.
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^v?\d+\.\d+\.\d+$')]
    [string] $Version,
    [string] $CompilerPath
)

$ErrorActionPreference = 'Stop'
$dist = Join-Path (Split-Path -Parent $PSScriptRoot) 'dist'
$archiveName = 'Sinus-windows-x86_64.zip'
$archive = Join-Path $dist $archiveName
$pattern = '^([a-fA-F0-9]{64})\s+\*?' + [regex]::Escape($archiveName) + '$'
$checksums = @(Get-Content -LiteralPath "$dist\SHA256SUMS.txt" | ForEach-Object {
    if ($_ -cmatch $pattern) { $Matches[1] }
})
if ($checksums.Count -ne 1 -or (Get-FileHash -LiteralPath $archive).Hash -ne $checksums[0]) {
    throw "Missing, duplicate or incorrect SHA256 checksum for $archiveName."
}
if (!$CompilerPath) {
    $CompilerPath = (Get-Command ISCC.exe -ErrorAction SilentlyContinue).Source
    if (!$CompilerPath) { $CompilerPath = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" }
}
if (!(Test-Path -LiteralPath $CompilerPath -PathType Leaf)) {
    throw 'Install Inno Setup 6.3 or newer or supply -CompilerPath pointing to ISCC.exe.'
}

$stage = Join-Path $dist ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    [IO.Compression.ZipFile]::ExtractToDirectory($archive, $stage)
    $app = Join-Path $stage 'Sinus'
    foreach ($file in @(
        'Sinus.exe', 'sinus-webview.exe', 'sinus-harness.exe', 'licenses/sinus-webview/LICENSE', 'licenses/sinus-webview/PROVENANCE.md', 'LICENSE', 'TRADEMARKS.md', 'THIRD_PARTY_NOTICES.md', 'licenses\blood\LICENSE', 'assets\Sinus.ico', 'assets\compat\host.cjs', 'docs\help.md',
        'assets\Aorta-Icon-coral-64x64.png', 'assets\Aorta-Logo-coral-860x256.png',
        'fonts\google\Kripa\Regular.ttf', 'fonts\google\Kripa\OFL.txt',
        'fonts\google\FiraCode\Regular.ttf', 'fonts\google\FiraCode\OFL.txt',
        'fonts\google\FiraMono\Regular.ttf', 'fonts\google\FiraMono\OFL.txt'
    )) {
        if (!(Test-Path -LiteralPath "$app\$file" -PathType Leaf)) { throw "Missing $file in $archiveName." }
    }
    Set-Content -LiteralPath "$app\.sinus-inno-install" -Value 'CoreyRo/Sinus' -Encoding ascii
    $productVersion = $Version.TrimStart('v')
    if ((Get-Content -LiteralPath "$app\.sinus-version" -Raw).Trim() -cne $productVersion) {
        throw 'Windows ZIP and setup versions differ.'
    }
    & $CompilerPath "/DSinusVersion=$productVersion" "/DPayload=$app" "/O$stage" "$PSScriptRoot\Sinus.iss"
    if ($LASTEXITCODE) { throw "Inno Setup compiler exited with code $LASTEXITCODE." }
    $filename = 'Sinus-Setup-windows-x86_64.exe'
    Move-Item -LiteralPath "$stage\$filename" -Destination "$dist\$filename" -Force
    Write-Output "$dist\$filename"
} finally {
    if ((Split-Path -Parent (Resolve-Path -LiteralPath $stage).Path) -eq $dist) {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}
