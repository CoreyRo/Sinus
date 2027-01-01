#Requires -Version 7.4
# Audit a complete release without executing its installers or unpacking files to disk.
param(
    [string] $Dist = (Join-Path (Split-Path -Parent $PSScriptRoot) 'dist'),
    [ValidatePattern('^\d+\.\d+\.\d+$')]
    [string] $Version = '0.2.0'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$Dist = (Get-Item -LiteralPath $Dist).FullName
$zip = 'Sinus-windows-x86_64.zip'
$linux = 'Sinus-linux-x86_64.tar.gz'
$deb = "sinus_${Version}_amd64.deb"
$source = "Sinus-$Version-source.zip"
$blood = 'Blood-0.0.30-source.zip'
$wgpu = 'wgpu-native-29.0.1.1-source.tar.gz'
$assets = @(
    $zip, 'Sinus-Setup-windows-x86_64.exe', $linux, $deb, 'install.ps1', 'install.sh',
    $source, $blood, $wgpu
)

# Accept only known basenames before using any manifest value as a path.
$hashes = @{}
foreach ($line in Get-Content -LiteralPath "$Dist/SHA256SUMS.txt") {
    if ($line -cnotmatch '^([0-9A-Fa-f]{64}) [ *](.+)$' -or $Matches[2] -cnotin $assets) {
        throw "Unexpected checksum entry: $line"
    }
    $name = $Matches[2]
    if ($hashes.ContainsKey($name)) { throw "Duplicate checksum for $name" }
    $hashes[$name] = $Matches[1]
}
foreach ($name in $assets) {
    if (!$hashes.ContainsKey($name)) { throw "Missing checksum for $name" }
    $file = Get-Item -LiteralPath "$Dist/$name"
    if ($file.Name -cne $name -or $file.LinkType -or !$file.Length) { throw "Invalid release file: $name" }
    if ((Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash -ne $hashes[$name]) {
        throw "SHA256 mismatch for $name"
    }
}

function Test-EntryPath([string] $Path, [string] $Prefix) {
    if (!$Path.StartsWith($Prefix, [StringComparison]::Ordinal) -or
        $Path -match '[:\\\x00-\x1f]|//|(^|/)\.{1,2}(/|$)|[. ](/|$)') {
        throw "Unsafe archive path: $Path"
    }
    if ($Path -match '/(\.git|\.ssh|\.aws|\.gh)(/|$)' -or
        $Path -match '/(\.env(\.[^/]*)?|\.netrc|\.npmrc|\.runner|\.credentials[^/]*|credentials(\.[^/]*)?|id_rsa|id_ed25519|[^/]+\.(pem|pfx|p12|key))$') {
        throw "Unexpected local data in archive: $Path"
    }
    if ($Path -match '/(fonts/v3\.5\.1|licenses/nerd-fonts)/') {
        throw "Obsolete patched font bundle: $Path"
    }
}

function Test-RequiredFiles($Files, $Required, $Archive) {
    foreach ($path in $Required) {
        if (!$Files.Contains($path)) { throw "Missing or empty $path in $Archive" }
    }
}

$license = Get-Content -LiteralPath "$PSScriptRoot/../LICENSE"
function Test-License($Lines, $Archive) {
    if (($Lines -join [Environment]::NewLine) -cne ($license -join [Environment]::NewLine)) {
        throw "LICENSE mismatch in $Archive"
    }
}

$common = @(
    'LICENSE', 'TRADEMARKS.md', 'THIRD_PARTY_NOTICES.md', 'licenses/blood/LICENSE', 'licenses/scopedfs/LICENSE', 'docs/help.md', 'assets/Orbit.svg',
    'assets/Aorta-Icon-coral-64x64.png', 'assets/Aorta-Logo-coral-860x256.png',
    'assets/compat/host.cjs', 'assets/compat/api.cjs', 'assets/compat/types.cjs',
    'fonts/google/Montserrat/Regular.ttf', 'fonts/google/Montserrat/SemiBold.ttf', 'fonts/google/Montserrat/Bold.ttf', 'fonts/google/Montserrat/OFL.txt',
    'fonts/google/FiraCode/Regular.ttf', 'fonts/google/FiraCode/OFL.txt',
    'fonts/google/FiraMono/Regular.ttf', 'fonts/google/FiraMono/OFL.txt',
    'fonts/google/Kripa/Regular.ttf', 'fonts/google/Kripa/OFL.txt'
)
$lock = (Get-Content -LiteralPath "$PSScriptRoot/../package.lock" -Raw).Replace("`r`n", "`n")
& "$PSScriptRoot/sync-serum-core.ps1"
$serumLock = (Get-Content -LiteralPath "$PSScriptRoot/serum-core.lock.json" -Raw).Replace("`r`n", "`n")
$serumFiles = ($serumLock | ConvertFrom-Json -AsHashtable).files
$harnessFiles = Get-Content -LiteralPath "$PSScriptRoot/harness-source.txt"
$common += $harnessFiles | Where-Object { $_.StartsWith("docs/harness-studio/", [StringComparison]::Ordinal) }
function Test-Zip($Archive, $Prefix, $Required, $LockName) {
    $zipFile = [IO.Compression.ZipFile]::OpenRead("$Dist/$Archive")
    try {
        $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        $files = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
        $scoped = [Collections.Generic.SortedDictionary[string,string]]::new([StringComparer]::Ordinal)
        $scopedPrefix = $Prefix + 'vendor/upstream/scopedfs/'
        foreach ($entry in $zipFile.Entries) {
            Test-EntryPath $entry.FullName $Prefix
            if ($entry.FullName -match '/(vcruntime|msvcp|concrt|vcomp)[^/]*\.dll$') {
                throw "Bundled Visual C++ runtime: $($entry.FullName)"
            }
            if ((($entry.ExternalAttributes -shr 16) -band 0xf000) -eq 0xa000) {
                throw "ZIP link: $($entry.FullName)"
            }
            if (!$seen.Add($entry.FullName.TrimEnd('/'))) { throw "Duplicate ZIP path: $($entry.FullName)" }
            if ($Archive -ceq $source -and $entry.Name -and $entry.FullName.StartsWith($scopedPrefix, [StringComparison]::Ordinal)) {
                $stream = $entry.Open()
                try {
                    $scoped.Add($entry.FullName.Substring($scopedPrefix.Length), [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)).ToLowerInvariant())
                } finally { $stream.Dispose() }
            }
            if (!$entry.Name -or !$entry.Length) { continue }
            [void]$files.Add($entry.FullName)
            $stream = $entry.Open()
            try {
                if ($entry.FullName -ceq $Prefix + 'licenses/scopedfs/LICENSE') {
                    $expected = (Get-FileHash -Algorithm SHA256 -LiteralPath "$PSScriptRoot/../licenses/scopedfs/LICENSE").Hash
                    if ([Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)) -cne $expected) { throw "Scopedfs license mismatch in $Archive" }
                } elseif ($LockName -and $entry.FullName -ceq $Prefix + $LockName) {
                    $reader = [IO.StreamReader]::new($stream)
                    try {
                        if ($reader.ReadToEnd().Replace("`r`n", "`n") -cne $lock) { throw "Lockfile mismatch in $Archive" }
                    } finally { $reader.Dispose() }
                } elseif ($Archive -ceq $source -and ($entry.FullName.StartsWith($Prefix + 'vendor/blood-host/', [StringComparison]::Ordinal) -or
                    $entry.FullName.StartsWith($Prefix + 'vendor/sinus-webview/', [StringComparison]::Ordinal) -or
                    $entry.FullName.Substring($Prefix.Length) -cin $harnessFiles -or
                    $entry.FullName.Substring($Prefix.Length) -cin @('package.blood', 'workspace.blood'))) {
                    $relative = $entry.FullName.Substring($Prefix.Length)
                    if ($relative.EndsWith('.png', [StringComparison]::Ordinal)) {
                        $expected = (Get-FileHash -Algorithm SHA256 -LiteralPath "$PSScriptRoot/../$relative").Hash
                        $actual = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream))
                        if ($actual -cne $expected) { throw "Packaged image differs: $relative" }
                        continue
                    }
                    $expected = Get-Content -LiteralPath "$PSScriptRoot/../$relative" -Raw -Encoding utf8
                    $reader = [IO.StreamReader]::new($stream, [Text.UTF8Encoding]::new($false, $true), $false)
                    try { $actual = $reader.ReadToEnd() } finally { $reader.Dispose() }
                    if ($actual.Replace("`r`n", "`n") -cne $expected.Replace("`r`n", "`n")) { throw "Packaged source differs: $relative" }
                } elseif ($Archive -ceq $source -and $entry.FullName -ceq $Prefix + 'scripts/serum-core.lock.json') {
                    $reader = [IO.StreamReader]::new($stream)
                    try {
                        if ($reader.ReadToEnd().Replace("`r`n", "`n") -cne $serumLock) { throw "Serum lockfile mismatch in $Archive" }
                    } finally { $reader.Dispose() }
                } elseif ($Archive -ceq $source -and $entry.FullName.StartsWith($Prefix + 'vendor/serum/', [StringComparison]::Ordinal)) {
                    $reader = [IO.StreamReader]::new($stream, [Text.UTF8Encoding]::new($false, $true), $false)
                    try { $body = $reader.ReadToEnd().Replace("`r`n", "`n") }
                    finally { $reader.Dispose() }
                    $digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($body)))
                    if ($digest -ne $serumFiles[$entry.Name]) { throw "Serum pin mismatch for $($entry.FullName)" }
                } elseif ($Archive -cne $blood -and $entry.FullName -ceq $Prefix + 'LICENSE') {
                    $reader = [IO.StreamReader]::new($stream)
                    try { Test-License (($reader.ReadToEnd() -replace '\r?\n\z', '') -split '\r?\n') $Archive }
                    finally { $reader.Dispose() }
                } else {
                    $stream.CopyTo([IO.Stream]::Null)
                }
            } finally { $stream.Dispose() }
        }
        if ($Archive -ceq $source) {
            $inventory = [Text.StringBuilder]::new()
            foreach ($file in $scoped.GetEnumerator()) { [void]$inventory.Append($file.Key).Append([char]0).Append($file.Value).Append([char]10) }
            $digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($inventory.ToString())))
            $pin = $overlay.packages | Where-Object name -eq scopedfs
            if ($digest -ne $pin.sha256) { throw "Scopedfs source tree differs in $Archive" }
        }
        Test-RequiredFiles $files ($Required | ForEach-Object { "$Prefix$_" }) $Archive
    } finally { $zipFile.Dispose() }
}

Test-Zip $zip 'Sinus/' ($common + @('Sinus.exe', 'sinus-webview.exe', 'sinus-harness.exe', 'licenses/sinus-webview/LICENSE', 'licenses/sinus-webview/PROVENANCE.md', 'assets/Sinus.ico'))
$sourceFiles = $common + @(
    'package.blood', 'package.lock', 'main.blood', 'Build-Linux.sh', 'Build-Windows.ps1', 'install.ps1', 'install.sh',
    'scripts/package-windows.ps1', 'scripts/package-linux.sh', 'scripts/package-inno.ps1', 'scripts/package-deb.sh',
    'scripts/build-webview.cjs', 'scripts/tests/webview-package.cjs', 'vendor/sinus-webview/package.blood',
    'vendor/sinus-webview/src/main.blood', 'vendor/sinus-webview/src/tokens.blood', 'vendor/sinus-webview/src/tags.blood',
    'vendor/sinus-webview/src/attr.blood', 'vendor/sinus-webview/src/panel.blood', 'vendor/sinus-webview/src/panel_tests.blood',
    'vendor/sinus-webview/src/worker.blood', 'vendor/sinus-webview/src/worker_tests.blood',
    'vendor/sinus-webview/refresh.ps1', 'vendor/sinus-webview/LICENSE', 'vendor/sinus-webview/PROVENANCE.md',
    'scripts/package-source.ps1', 'scripts/add-scoped-source.ps1', 'scripts/stage-desktop.cjs', 'scripts/desktop-files.txt', 'scripts/package-blood-source.ps1', 'scripts/package-wgpu-source.sh', 'scripts/verify-release.ps1',
    'scripts/scan-blood.ps1', 'scripts/scan-blood.sh', 'scripts/test-scan-blood.ps1', 'scripts/test-scan-blood.sh',
    'workspace.blood', 'blood-resource.json', 'scripts/serum-core.lock.json', 'scripts/sync-serum-core.ps1', 'docs/serum-core.md'
)
$overlay = Get-Content -LiteralPath "$PSScriptRoot/../vendor/blood-host/sources.json" -Raw | ConvertFrom-Json
$sourceFiles += @('vendor/blood-host/README.md', 'vendor/blood-host/build.cjs', 'vendor/blood-host/sources.json',
    'vendor/blood-host/atspi/bridge.c', 'vendor/blood-host/atspi/build.sh')
$sourceFiles += $harnessFiles
$sourceFiles += $overlay.patches | ForEach-Object { "vendor/blood-host/patches/$($_.file)" }
$sourceFiles += $serumFiles.Keys | ForEach-Object { "vendor/serum/$_" }
$appRoot = (Get-Item -LiteralPath "$PSScriptRoot/../src").FullName
$sourceFiles += Get-ChildItem -LiteralPath $appRoot -Recurse -File -Filter '*.blood' | ForEach-Object {
    'src/' + [IO.Path]::GetRelativePath($appRoot, $_.FullName).Replace('\', '/')
}
$helperRoot = (Get-Item -LiteralPath "$PSScriptRoot/../vendor/sinus-webview").FullName
$sourceFiles += Get-ChildItem -LiteralPath $helperRoot -Recurse -File -Filter '*.blood' | ForEach-Object {
    'vendor/sinus-webview/' + [IO.Path]::GetRelativePath($helperRoot, $_.FullName).Replace('\', '/')
}
Test-Zip $source "Sinus-$Version/" $sourceFiles 'package.lock'
$bloodFiles = @(
    'SINUS-SOURCE.md', 'SINUS-package.lock', 'LICENSE', 'THIRD-PARTY-NOTICES.md', 'UNICODE-LICENSE.txt',
    'std/package.blood', 'std/rt/arena.blood'
)
$bloodFiles += [regex]::Matches($lock, 'path: "(pkg/[^"]+)"') | ForEach-Object { "$($_.Groups[1].Value)/package.blood" }
Test-Zip $blood 'Blood-0.0.30/' $bloodFiles 'SINUS-package.lock'

# Read the vendored tree directly so spaces in upstream paths and tar extension
# records are handled identically on Windows and Linux.
$wgpuPrefix = 'wgpu-native-29.0.1.1-source/'
$wgpuFiles = @(
    'SINUS-BUILD.txt', 'LICENSE.MIT', 'LICENSE.APACHE', 'Cargo.lock', 'Cargo.toml', 'src/lib.rs',
    'ffi/wgpu.h', 'ffi/webgpu-headers/webgpu.h', 'examples/vendor/glfw/CMakeLists.txt',
    '.cargo/config.toml', 'vendor/wgpu-core-29.0.3/Cargo.toml', 'vendor/wgpu-hal-29.0.3/Cargo.toml'
)
$gzip = [IO.Compression.GZipStream]::new([IO.File]::OpenRead("$Dist/$wgpu"), [IO.Compression.CompressionMode]::Decompress)
try {
    $tar = [System.Formats.Tar.TarReader]::new($gzip)
    try {
        $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        $files = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
        while ($entry = $tar.GetNextEntry()) {
            Test-EntryPath $entry.Name $wgpuPrefix
            if (!$seen.Add($entry.Name.TrimEnd('/'))) { throw "Duplicate $wgpu path: $($entry.Name)" }
            if ($entry.EntryType -eq 'Directory') { continue }
            if ($entry.EntryType -ne 'RegularFile') { throw "Unexpected $wgpu entry: $($entry.Name)" }
            if ($entry.Length) { [void]$files.Add($entry.Name) }
        }
        Test-RequiredFiles $files ($wgpuFiles | ForEach-Object { "$wgpuPrefix$_" }) $wgpu
    } finally { $tar.Dispose() }
} finally { $gzip.Dispose() }

# GNU tar and Windows bsdtar have different owner and date columns. Both
# put the mode first. The packaged paths contain no whitespace.
function Test-TarListing($Listing, $Prefix, $Required, $Archive) {
    $files = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($line in $Listing) {
        $columns = $line -split '\s+'
        $mode = $columns[0]
        $sizeIndex = switch ($columns.Count) {
            6 { 2 } # GNU tar and dpkg-deb
            9 { 4 } # bsdtar
            default { throw "Unexpected $Archive entry: $line" }
        }
        if ($mode -cnotmatch '^[-d]' -or $columns[$sizeIndex] -notmatch '^\d+$') {
            throw "Unexpected $Archive entry: $line"
        }
        $size = [long]$columns[$sizeIndex]
        $path = $columns[-1] -creplace '^\./', ''
        if (!$path -and $mode.StartsWith('d')) { continue }
        Test-EntryPath $path $Prefix
        if (!$seen.Add($path.TrimEnd('/'))) { throw "Duplicate $Archive entry: $path" }
        if ($mode.StartsWith('d') -or !$size) { continue }
        [void]$files.Add($path)
        if ($path -cin @('Sinus/sinus', 'Sinus/sinus-webview', 'Sinus/sinus-harness', 'usr/lib/sinus/sinus-harness', 'usr/lib/sinus/sinus-webview', 'Sinus/install.sh', 'usr/bin/sinus', 'usr/lib/sinus/sinus') -and $mode[3] -ne 'x') {
            throw "Missing execute permission for $path"
        }
    }
    Test-RequiredFiles $files $Required $Archive
}

$shared = $common + @(
    'sinus', 'sinus-webview', 'sinus-harness', 'licenses/sinus-webview/LICENSE', 'licenses/sinus-webview/PROVENANCE.md', 'lib/libwgpu_native.so', 'lib/libsinus-atspi.so', 'assets/Sinus.svg', 'licenses/wgpu-native/LICENSE.MIT',
    'licenses/wgpu-native/LICENSE.APACHE', 'licenses/wgpu-deps/NOTICE.txt'
)
$portable = $shared + @('sinus.desktop', 'install.sh')
Test-TarListing (tar -tzvf "$Dist/$linux") 'Sinus/' ($portable | ForEach-Object { "Sinus/$_" }) $linux
Test-License (tar -xOf "$Dist/$linux" Sinus/LICENSE) $linux

$package = "$Dist/$deb"
if ($IsWindows) {
    # PowerShell 7.4 preserves binary data between native commands.
    $control = tar -xOf $package control.tar.xz | tar -xOf - ./control
    $listing = tar -xOf $package data.tar.xz | tar -tvf -
} else {
    $control = dpkg-deb --field $package
    $listing = dpkg-deb --contents $package
}
foreach ($field in 'Package: sinus', "Version: $Version", 'Architecture: amd64') {
    if ($field -cnotin $control) { throw "Missing $deb field: $field" }
}
$dependencies = (($control | Where-Object { $_ -cmatch '^Depends: ' }) -creplace '^Depends: ', '') -split ',\s*'
foreach ($dependency in 'libatk1.0-0t64', 'libatk-bridge2.0-0t64', 'at-spi2-core') {
    if ($dependency -cnotin $dependencies) { throw "Missing Linux accessibility dependency $dependency in $deb" }
}
$required = @('usr/bin/sinus', 'usr/share/applications/sinus.desktop', 'usr/share/icons/hicolor/scalable/apps/sinus.svg', 'usr/share/doc/sinus/copyright')
$required += $shared | ForEach-Object { "usr/lib/sinus/$_" }
Test-TarListing $listing 'usr/' $required $deb
foreach ($member in './usr/lib/sinus/LICENSE', './usr/share/doc/sinus/copyright') {
    if ($IsWindows) {
        $content = tar -xOf $package data.tar.xz | tar -xOf - $member
    } else {
        $content = dpkg-deb --fsys-tarfile $package | tar -xOf - $member
    }
    Test-License $content "$deb $member"
}
Write-Output "Verified Sinus $Version checksums and package contents in $Dist"
