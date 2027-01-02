#Requires -Version 7.4
# Run with gh authenticated, or supply the exact upstream tarball for offline packaging.
param(
    [string] $Dist = (Join-Path $PSScriptRoot '../dist'),
    [string] $Archive
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$version = '0.0.30'
$commit = 'c28f09053cb2fdabfd3bd6ee6aa8222ad3614309'
$sha256 = '43880aa498a718c4a949361f8203095b659822723009fea2ad31b977977c1746'
$endpoint = "repos/anomalyco/blood/tarball/$commit"
$lock = (Get-Content -LiteralPath "$PSScriptRoot/../package.lock" -Raw).Replace("`r`n", "`n")
$lockHash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($lock)))
$overlay = Get-Content -LiteralPath "$PSScriptRoot/../vendor/blood-host/sources.json" -Raw | ConvertFrom-Json
if ($lockHash -ne $overlay.lockSha256) {
    throw 'package.lock changed. Review the Blood source pins and package list before bundling.'
}
$packages = @()
foreach ($entry in [regex]::Matches($lock, 'LockedDep\s*\{([^}]+)\}')) {
    $record = $entry.Groups[1].Value
    if ($record -match 'name: "scopedfs"') { continue }
    if ($record -cnotmatch ('commit: "' + $commit + '"') -or $record -cnotmatch 'path: "(pkg/[^"]+)"') {
        throw "Expected an official Blood package at upstream commit $commit."
    }
    $packages += $Matches[1]
}
if (!$packages.Count) { throw 'No official Blood packages found in the lock.' }
$required = @('LICENSE', 'THIRD-PARTY-NOTICES.md', 'UNICODE-LICENSE.txt', 'std/package.blood', 'std/rt/arena.blood')
$required += $packages | ForEach-Object { "$_/package.blood" }
$instructions = @"
Blood $version (MIT, Copyright (c) 2026 Anomaly)

Sinus links the Blood runtime (std/rt), standard library (std) and packages
listed in SINUS-package.lock. This is the full upstream source tree. See
LICENSE, THIRD-PARTY-NOTICES.md and UNICODE-LICENSE.txt for terms and credits.

Tag: https://github.com/anomalyco/blood/releases/tag/v$version
Source: https://github.com/anomalyco/blood/tree/$commit
Archive: https://api.github.com/$endpoint
Upstream tar.gz SHA-256: $sha256

Verify this ZIP against the Sinus SHA256SUMS.txt, then extract it with
Expand-Archive or unzip. Read README.md for Blood setup. For Sinus, extract
the separate Sinus source archive and follow its README.md build instructions
with Blood $version. Compare its package.lock with SINUS-package.lock for the
exact package versions, commits, paths and BLAKE3 hashes. Set SINUS_BLOOD_SOURCE
to this extracted directory to build offline using the matching host patches
under vendor/blood-host in the Sinus archive.

Included package paths
$($packages -join "`n")
"@

$output = New-Item -ItemType Directory -Path $Dist -Force
$temp = Join-Path $output.FullName ([guid]::NewGuid().ToString())
$prefix = "Blood-$version/"
try {
    if (!$Archive) {
        $Archive = "$temp.tar.gz"
        gh api $endpoint > $Archive
    }
    if ((Get-FileHash -LiteralPath $Archive -Algorithm SHA256).Hash -ne $sha256) {
        throw 'Blood upstream archive SHA-256 mismatch.'
    }
    $gzip = [IO.Compression.GZipStream]::new([IO.File]::OpenRead((Get-Item -LiteralPath $Archive).FullName), [IO.Compression.CompressionMode]::Decompress)
    try {
        $tar = [System.Formats.Tar.TarReader]::new($gzip)
        $zip = [IO.Compression.ZipFile]::Open("$temp.zip", 'Create')
        try {
            while ($entry = $tar.GetNextEntry()) {
                if ($entry.EntryType -in 'Directory', 'GlobalExtendedAttributes') { continue }
                if ($entry.EntryType -ne 'RegularFile') { throw "Unsupported source entry $($entry.Name)" }
                $path = $entry.Name.Split('/', 2)[1]
                $file = $zip.CreateEntry("$prefix$path")
                $file.ExternalAttributes = (0x8000 -bor [int]$entry.Mode) -shl 16
                $stream = $file.Open()
                try {
                    if ($entry.DataStream) { $entry.DataStream.CopyTo($stream) }
                } finally { $stream.Dispose() }
                if ($path -cin $required) { $required = $required -cne $path }
            }
            if ($required.Count) { throw "Missing Blood sources or notices: $($required -join ', ')" }
            foreach ($item in @{'SINUS-SOURCE.md' = $instructions; 'SINUS-package.lock' = $lock}.GetEnumerator()) {
                $writer = [IO.StreamWriter]::new($zip.CreateEntry("$prefix$($item.Key)").Open())
                try { $writer.Write($item.Value) } finally { $writer.Dispose() }
            }
        } finally { $zip.Dispose() }
    } finally { $gzip.Dispose() }
    Move-Item -LiteralPath "$temp.zip" -Destination (Join-Path $output.FullName "Blood-$version-source.zip") -Force
} finally {
    Remove-Item -LiteralPath "$temp.tar.gz", "$temp.zip" -ErrorAction SilentlyContinue
}
