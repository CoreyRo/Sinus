#Requires -Version 7.0
param(
    [Parameter(Mandatory)] [string] $Dist,
    [Parameter(Mandatory)] [version] $Version
)
$ErrorActionPreference = 'Stop'
$gate = Join-Path $PSScriptRoot '../verify-public-installer.ps1'
$name = 'Sinus-Setup-windows-x86_64.exe'
$installer = Join-Path $Dist $name
$digest = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash
# The digest here exercises the verifier. Release approval supplies an independent value.
$unsigned = @{ Installer = $installer; AllowUnsigned = $true; ExpectedVersion = "$Version"; ApprovedInstallerSha256 = $digest }
& $gate @unsigned

function Assert-Rejected([hashtable] $Arguments, [string] $Reason) {
    try { & $gate @Arguments }
    catch {
        if ($_.Exception.Message -notlike "*$Reason*") { throw }
        return
    }
    throw "Expected rejection: $Reason"
}
Assert-Rejected @{ Installer = $installer; ApprovedInstallerSha256 = $digest; ApprovedCertificateSha256 = ('f' * 64) } 'valid embedded'
$invalid = $unsigned.Clone()
$invalid.ApprovedInstallerSha256 = '0' * 64
Assert-Rejected $invalid 'approved digest'
$invalid = $unsigned.Clone()
$invalid.ExpectedVersion = "$($Version.Major).$($Version.Minor).$($Version.Build + 1)"
Assert-Rejected $invalid 'embedded version'
$invalid = $unsigned.Clone()
$invalid.AllowUnsigned = $false
Assert-Rejected $invalid 'Explicit unsigned approval'
# A matching hash alone must never admit a renamed text file.
$scratch = [IO.Directory]::CreateTempSubdirectory('sinus-setup-format-')
try {
    $fake = Join-Path $scratch.FullName $name
    [IO.File]::WriteAllText($fake, 'Test fixture')
    $invalid = $unsigned.Clone()
    $invalid.Installer = $fake
    $invalid.ApprovedInstallerSha256 = (Get-FileHash -LiteralPath $fake).Hash
    $accepted = $true
    try { & $gate @invalid } catch { $accepted = $false }
    if ($accepted) { throw 'Accepted non-executable input.' }
} finally {
    if (Test-Path -LiteralPath $fake) { Remove-Item -LiteralPath $fake }
    $scratch.Delete()
}
Write-Output 'Windows installer verification checks passed.'
