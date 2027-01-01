#Requires -Version 7.3
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
if (!$IsWindows) { throw 'Use test-scan-blood.sh on Linux.' }
$gate = Join-Path $PSScriptRoot 'scan-blood.ps1'
$pwsh = (Get-Process -Id $PID).Path
$originalBin = [Environment]::GetEnvironmentVariable('BLOOD_SCANNER_WINDOWS_BIN')
$fixtures = [IO.Directory]::CreateTempSubdirectory('sinus-native-scanner-fixtures-').FullName

function Assert-Scan([string] $Label, [int] $Expected, [string] $Directory) {
    $output = @(& $pwsh -NoProfile -NonInteractive -File $gate -Project $Directory 2>&1)
    if ($LASTEXITCODE -ne $Expected -or $output.Count -ne 1 -or
        [string]$output[0] -notlike 'Blood Scanner 0.20.2:*' -or
        ([string]$output[0]).Contains($fixtures) -or ([string]$output[0]).Contains('private-fixture-marker')) {
        throw "Unexpected status or unredacted output for $Label (expected $Expected, got $LASTEXITCODE)."
    }
    Write-Output "PASS $Label (exit $Expected)"
}

function Add-FixtureMetadata([string] $Directory) {
    [IO.File]::WriteAllText((Join-Path $Directory '.gitignore'), '.blood/')
    [IO.File]::WriteAllText((Join-Path $Directory 'README.md'), 'Temporary scanner gate fixture.')
    [IO.File]::WriteAllText((Join-Path $Directory 'SECURITY.md'), 'Report scanner test failures to the project maintainers.')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot '../LICENSE') -Destination $Directory
}

try {
    $good = [IO.Directory]::CreateDirectory((Join-Path $fixtures 'valid project')).FullName
    $empty = [IO.Directory]::CreateDirectory((Join-Path $fixtures 'empty')).FullName
    $source = Join-Path $good 'main.blood'
    [IO.File]::WriteAllText((Join-Path $good 'package.blood'), 'Package { name: "fixture", version: "1.0.0", toolchain: "0.0.30", entry: "fixture.main" }')
    [IO.File]::WriteAllText($source, "namespace fixture`npub fn main() -> u8 { 0 }")
    Add-FixtureMetadata $good
    Assert-Scan 'complete project' 0 $good

    $flows = [IO.Directory]::CreateDirectory((Join-Path $good '.github/workflows')).FullName
    $flow = Join-Path $flows 'fixture.yml'
    # This temporary workflow has no jobs and is never sent to GitHub.
    [IO.File]::WriteAllText($flow, "name: private-fixture-marker`non: [push]`npermissions: write-all`njobs: {}")
    Assert-Scan 'high severity' 1 $good
    [IO.File]::Delete($flow)

    [IO.File]::WriteAllBytes($source, [byte[]]@(255, 0))
    Assert-Scan 'required source unavailable' 3 $good
    Assert-Scan 'missing manifest' 2 $empty
    $env:BLOOD_SCANNER_WINDOWS_BIN = Join-Path $fixtures 'absent.exe'
    Assert-Scan 'missing configured binary' 2 $good
    $env:BLOOD_SCANNER_WINDOWS_BIN = $source
    Assert-Scan 'checksum mismatch' 2 $good
} finally {
    [Environment]::SetEnvironmentVariable('BLOOD_SCANNER_WINDOWS_BIN', $originalBin)
    $full = [IO.Path]::GetFullPath($fixtures)
    $temp = [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetTempPath())
    if ((Split-Path -Parent $full) -eq $temp -and (Split-Path -Leaf $full).StartsWith('sinus-native-scanner-fixtures-')) {
        Remove-Item -LiteralPath $full -Recurse -Force
    }
}

# Actions propagates the last child exit code, including the expected checksum rejection.
exit 0
