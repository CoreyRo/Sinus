#requires -Version 7.0
# The native test writes a fresh receipt only after all startup assertions pass.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$profileDir = Join-Path ([IO.Path]::GetTempPath()) ("SerumRestart-" + [guid]::NewGuid().ToString('N'))
$previous = @{}
foreach ($name in 'SINUS_RESTART_PROFILE', 'SINUS_RESTART_PHASE', 'BLOOD_NO_VERDICT_CACHE') {
    $previous[$name] = [Environment]::GetEnvironmentVariable($name)
}
Push-Location -LiteralPath $root
try {
    [void][IO.Directory]::CreateDirectory($profileDir)
    $env:SINUS_RESTART_PROFILE = $profileDir
    $env:BLOOD_NO_VERDICT_CACHE = '1'
    # Each invocation starts a separate native process with the same private profile.
    foreach ($phase in 'initial', 'custom', 'restore', 'follow') {
        $env:SINUS_RESTART_PHASE = $phase
        node ./vendor/blood-host/build.cjs test --no-color -k 'Sinus embedded theme process restart'
        if ($LASTEXITCODE -ne 0) { throw "Theme check failed at $phase (exit $LASTEXITCODE)." }
        $receipt = Join-Path $profileDir "$phase.ok"
        if (!(Test-Path -LiteralPath $receipt -PathType Leaf)) { throw "Missing fresh theme proof for $phase." }
        Write-Host "Sinus $phase startup · $(Get-Content -LiteralPath $receipt -Raw)"
    }
} finally {
    foreach ($name in $previous.Keys) { [Environment]::SetEnvironmentVariable($name, $previous[$name]) }
    Pop-Location
    if (Test-Path -LiteralPath $profileDir -PathType Container) { Remove-Item -LiteralPath $profileDir -Recurse -Force }
}
