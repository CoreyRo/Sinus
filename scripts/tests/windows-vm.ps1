#Requires -Version 7.3
# Read-only probes for a disposable Windows x64 guest. Supply the verified
# offline ZIP, setup, source ZIP and trusted SHA256SUMS.txt in -Dist.
# This script never starts setup, changes registration or downloads files.
#
# 1. On a clean snapshot use -Phase MissingRuntime. Check that setup refuses
#    to proceed and the portable installer stops before creating a folder.
#    Provision VC++ x64 offline and run -Phase Candidate. Take a snapshot.
# 2. Install as a standard user. Run -Phase Installed, then query
#    Sinus.exe --agent-help worktree from another folder before first launch.
#    Check the close, Exit and Continue paths, then Help > License and source.
# 3. On a second snapshot with a verified Pulse installation, create a test
#    conversation and change a setting. Close the app, then capture:
#    $saved = (Get-FileHash "$env:LOCALAPPDATA/Pulse/pulse-history.json").Hash
#    Run the upgrade and same-version reinstall. After each, use
#    -Phase Installed -ProfileHash $saved before opening the app.
# 4. Verify the older build blocks replacement without explicit opt-in.
#    For an authorized rollback use its own -Dist and -Version, then upgrade
#    again. Uninstall in Settings. Run -Phase Removed -ProfileHash $saved.
#    Keep logs inside the disposable guest. Restore the snapshot when done.
param(
    [Parameter(Mandatory)] [string] $Dist,
    [ValidateSet('Candidate','MissingRuntime','Installed','Removed')] [string] $Phase = 'Candidate',
    [ValidatePattern('^\d+\.\d+\.\d+$')] [string] $Version = '0.2.0',
    [string] $App = "$env:LOCALAPPDATA/Programs/Sinus Desktop",
    [string] $ProfileHash
)

$ErrorActionPreference = 'Stop'
if (!$IsWindows -or [Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'Use a Windows x64 guest.'
}
$Dist = (Resolve-Path -LiteralPath $Dist).Path
$names = 'Sinus-windows-x86_64.zip','Sinus-Setup-windows-x86_64.exe',"Sinus-$Version-source.zip"
$lines = Get-Content -LiteralPath "$Dist/SHA256SUMS.txt"
foreach ($name in $names) {
    $pattern = '^([0-9a-fA-F]{64})\s+\*?' + [regex]::Escape($name) + '$'
    $found = @($lines | ForEach-Object { if ($_ -cmatch $pattern) { $Matches[1] } })
    if ($found.Count -ne 1 -or (Get-FileHash -LiteralPath "$Dist/$name").Hash -ne $found[0]) {
        throw "Missing, duplicate, or incorrect digest for $name."
    }
}
$setup = Get-Item -LiteralPath "$Dist/$($names[1])"
if ($setup.VersionInfo.FileVersion.Trim() -ne "$Version.0") { throw 'Unexpected setup version.' }

function Read-Hash($Entry) {
    $stream = $Entry.Open()
    try { [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)) }
    finally { $stream.Dispose() }
}

# Git archives contain LF. Working copies may produce a CRLF Windows ZIP.
# Keep the binary and installed-file comparisons byte-exact.
function Read-LicenseText($Entry) {
    $reader = [IO.StreamReader]::new($Entry.Open(), [Text.UTF8Encoding]::new($false,$true), $false)
    try { $reader.ReadToEnd().Replace("`r`n","`n") }
    finally { $reader.Dispose() }
}

$payload = [IO.Compression.ZipFile]::OpenRead("$Dist/$($names[0])")
try {
    $source = [IO.Compression.ZipFile]::OpenRead("$Dist/$($names[2])")
    try {
        foreach ($path in 'LICENSE','TRADEMARKS.md','THIRD_PARTY_NOTICES.md','licenses/blood/LICENSE',
            'assets/Aorta-Icon-coral-64x64.png','assets/Aorta-Logo-coral-860x256.png',
            'fonts/google/Kripa/Regular.ttf','fonts/google/Kripa/OFL.txt','docs/help.md','docs/agent-help.json') {
            $binaryEntry = $payload.GetEntry("Sinus/$path")
            $sourceEntry = $source.GetEntry("Sinus-$Version/$path")
            if (!$binaryEntry.Length -or !$sourceEntry.Length) { throw "Missing source or packaged file: $path" }
            $same = if ($path -match '\.(png|ttf)$') { (Read-Hash $binaryEntry) -eq (Read-Hash $sourceEntry) }
                    else { (Read-LicenseText $binaryEntry) -ceq (Read-LicenseText $sourceEntry) }
            if (!$same) { throw "Mismatched source and packaged file: $path" }
        }
        if (!$source.GetEntry("Sinus-$Version/main.blood").Length) { throw 'Missing main.blood in the source archive.' }
        Write-Output 'Matched license, notices, Aorta artwork, Kripa/OFL and help with the source archive.'
    } finally { $source.Dispose() }

    # Use the same registry view as Inno, even from a 64-bit PowerShell host.
    $machine = [Microsoft.Win32.RegistryKey]::OpenBaseKey('LocalMachine','Registry32')
    try {
        $key = $machine.OpenSubKey('SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64')
        try { $registered = $key -and $key.GetValue('Installed') -eq 1 }
        finally { if ($key) { $key.Dispose() } }
    } finally { $machine.Dispose() }
    $dll = Test-Path -LiteralPath "$env:SystemRoot/System32/vcruntime140.dll" -PathType Leaf
    Write-Output "VC++ x64 registration $registered, vcruntime140.dll $dll."
    if ($Phase -eq 'MissingRuntime') {
        if ($registered -or $dll) { throw 'Use the snapshot without the x64 runtime.' }
        return
    }
    if (!$registered -or !$dll) { throw 'Install the offline VC++ x64 prerequisite in the guest and rerun this probe.' }
    if ($Phase -eq 'Candidate') { return }

    $registration = 'HKCU:/Software/Microsoft/Windows/CurrentVersion/Uninstall/CoreyRo.Pulse.Desktop_is1'
    $history = "$env:LOCALAPPDATA/Pulse/pulse-history.json"
    if ($ProfileHash -and (Get-FileHash -LiteralPath $history).Hash -ne $ProfileHash) { throw 'History or preferences changed.' }
    if ($Phase -eq 'Removed') {
        if ((Test-Path -LiteralPath $registration) -or (Test-Path -LiteralPath "$App/.sinus-inno-install")) {
            throw 'The setup marker or registration remains.'
        }
    } else {
        $installed = Get-ItemProperty -LiteralPath $registration
        if ($installed.DisplayVersion -ne $Version -or $installed.InstallLocation.TrimEnd('\') -ne $App.TrimEnd('\') -or
            (Get-Content -LiteralPath "$App/.sinus-inno-install" -Raw).Trim() -cne 'CoreyRo/Sinus') {
            throw 'Unexpected setup registration or folder marker.'
        }
    }
    $count = 0
    foreach ($entry in $payload.Entries) {
        if (!$entry.Name) { continue }
        if ($entry.FullName -cnotmatch '^Sinus/[^:/\\]+(/[^:/\\]+)*$' -or $entry.FullName -match '/\.{1,2}(/|$)') {
            throw "Unexpected payload path: $($entry.FullName)"
        }
        $path = Join-Path $App $entry.FullName.Substring(6)
        if ($Phase -eq 'Removed') {
            if (Test-Path -LiteralPath $path) { throw "Installed file remains: $path" }
        } elseif ((Get-FileHash -LiteralPath $path).Hash -ne (Read-Hash $entry)) {
            throw "Installed file differs from the ZIP: $path"
        }
        $count++
    }
    Write-Output "$Phase verification passed for $count files."
} finally { $payload.Dispose() }
