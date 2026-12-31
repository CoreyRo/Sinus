#Requires -Version 7.0
# Read-only gate for an approved public Windows installer. Private CI stages unsigned builds.
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string] $Installer,
    [Parameter(Mandatory)]
    [ValidatePattern('^[0-9a-fA-F]{64}$')]
    [string] $ApprovedCertificateSha256,
    [Parameter(Mandatory)]
    [ValidatePattern('^[0-9a-fA-F]{64}$')]
    [string] $ApprovedInstallerSha256
)

$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'Run the public installer check on Windows.' }
$file = Get-Item -LiteralPath $Installer -Force
if ($file -isnot [IO.FileInfo] -or $file.LinkType -or $file.Name -cne 'Sinus-Setup-windows-x86_64.exe') {
    throw 'Expected the final Sinus setup executable as an ordinary file.'
}

# Keep the same bytes available to both verification steps.
$stream = [IO.File]::Open($file.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
try {
    $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
    if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode' -or !$signature.SignerCertificate) {
        throw 'Public release requires a valid embedded Windows installer signature.'
    }
    $fingerprint = $signature.SignerCertificate.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256)
    if ($fingerprint -ne $ApprovedCertificateSha256) { throw 'The installer signer differs from the approved certificate.' }
    $digest = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
    if ($digest -ne $ApprovedInstallerSha256) { throw 'The signed installer differs from the approved file.' }
    Write-Output "Verified $($file.Name) SHA256 $digest"
} finally {
    $stream.Dispose()
}
