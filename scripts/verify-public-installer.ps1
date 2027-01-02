#Requires -Version 7.0
# Read-only gate for an approved public Windows installer.
[CmdletBinding(DefaultParameterSetName = 'Signed')]
param(
    [Parameter(Mandatory)]
    [string] $Installer,
    [Parameter(Mandatory, ParameterSetName = 'Signed')]
    [ValidatePattern('^[0-9a-fA-F]{64}$')]
    [string] $ApprovedCertificateSha256,
    [Parameter(Mandatory)]
    [ValidatePattern('^[0-9a-fA-F]{64}$')]
    [string] $ApprovedInstallerSha256,
    [Parameter(Mandatory, ParameterSetName = 'Unsigned')]
    [switch] $AllowUnsigned,
    [Parameter(Mandatory, ParameterSetName = 'Unsigned')]
    [ValidatePattern('^\d+\.\d+\.\d+$')]
    [string] $ExpectedVersion
)

$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'Run the public installer check on Windows.' }
$file = Get-Item -LiteralPath $Installer -Force
if ($file -isnot [IO.FileInfo] -or $file.LinkType -or $file.Name -cne 'Sinus-Setup-windows-x86_64.exe') {
    throw 'Expected the final Sinus setup executable as an ordinary file.'
}

# Deny writes and replacement while each verifier inspects the same file.
$stream = [IO.File]::Open($file.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
try {
    $digest = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
    if ($digest -ne $ApprovedInstallerSha256) { throw 'Installer SHA-256 differs from the independently approved digest.' }
    $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
    if ($PSCmdlet.ParameterSetName -eq 'Unsigned') {
        if (!$AllowUnsigned -or $signature.Status -ne 'NotSigned' -or $signature.SignatureType -ne 'None' -or $signature.SignerCertificate) {
            throw 'Explicit unsigned approval requires a setup file with no signature.'
        }
        $stream.Position = 0
        $reader = [Reflection.PortableExecutable.PEReader]::new($stream, [Reflection.PortableExecutable.PEStreamOptions]::LeaveOpen)
        try {
            if (!$reader.PEHeaders.PEHeader -or !$reader.PEHeaders.IsExe) { throw 'Expected a Windows PE executable.' }
        } finally {
            $reader.Dispose()
        }
        $info = $file.VersionInfo
        if ($info.ProductName.Trim() -cne 'Sinus' -or $info.FileDescription.Trim() -cne 'Sinus + Serum IDE Setup' -or
            $info.ProductVersion.Trim() -cne $ExpectedVersion -or $info.FileVersion.Trim() -cne "$ExpectedVersion.0") {
            throw 'Installer identity or embedded version differs from the expected Sinus setup.'
        }
        Write-Output "Verified unsigned $($file.Name) version $ExpectedVersion SHA256 $digest"
    } else {
        if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode' -or !$signature.SignerCertificate) {
            throw 'Public release requires a valid embedded Windows installer signature.'
        }
        $fingerprint = $signature.SignerCertificate.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256)
        if ($fingerprint -ne $ApprovedCertificateSha256) { throw 'The installer signer differs from the approved certificate.' }
        Write-Output "Verified signed $($file.Name) SHA256 $digest"
    }
} finally {
    $stream.Dispose()
}
