#Requires -Version 7.3
# Test a trusted local Windows build. An earlier ZIP and its SHA256SUMS.txt
# may be supplied in -PreviousDist to exercise downgrade and re-upgrade.
param(
    [string] $Dist = "$PSScriptRoot/../../dist",
    [string] $PreviousDist
)

$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'Run this check on Windows x64.' }
$repo = (Resolve-Path -LiteralPath "$PSScriptRoot/../..").Path
$archive = 'Sinus-windows-x86_64.zip'
$installer = Join-Path $repo 'install.ps1'
$scratch = [IO.Directory]::CreateTempSubdirectory('sinus-package-').FullName
$originalLocal = $env:LOCALAPPDATA
$originalRoaming = $env:APPDATA

function Get-PayloadHashes($Folder, [switch] $Previous) {
    $zip = [IO.Compression.ZipFile]::OpenRead("$Folder/$archive")
    $hashes = @{}
    try {
        foreach ($entry in $zip.Entries) {
            $name = $entry.FullName.Replace('\', '/')
            if (!$name.StartsWith('Sinus/') -or $name -match '(^|/)\.\.?(/|$)|:') { throw "Unexpected path $name" }
            if (!$entry.Name) { continue }
            $path = $name.Substring(6)
            if ($path -match '(^|/)(blood-scanner|aorta|blood)(\.exe)?$' -or
                ($path -cnotin @('Sinus.exe','sinus-webview.exe', 'sinus-harness.exe') -and $path -match '\.(exe|dll|pdb|lib|obj|exp|so|dylib|a|o)$')) {
                throw "Unexpected development binary in Windows payload: $path"
            }
            $stream = $entry.Open()
            try { $hashes.Add($path, [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream))) }
            finally { $stream.Dispose() }
        }
    } finally { $zip.Dispose() }
    foreach ($required in 'Sinus.exe','LICENSE','TRADEMARKS.md','THIRD_PARTY_NOTICES.md','licenses/blood/LICENSE',
        'assets/Aorta-Icon-coral-64x64.png','assets/Aorta-Logo-coral-860x256.png',
        'fonts/google/Kripa/Regular.ttf','fonts/google/Kripa/OFL.txt','docs/agent-help.json','docs/help.md') {
        if (!$hashes.ContainsKey($required)) { throw "Missing $required" }
    }
    if (!$Previous) {
        foreach ($required in 'sinus-webview.exe', 'sinus-harness.exe', 'licenses/sinus-webview/LICENSE', 'licenses/sinus-webview/PROVENANCE.md') {
            if (!$hashes.ContainsKey($required)) { throw "Missing $required" }
        }
    }
    return $hashes
}

function Assert-Payload($Folder, $Hashes) {
    foreach ($file in $Hashes.Keys) {
        if ($Folder -eq $repo -and $file -eq '.sinus-version') { continue }
        $path = if ($Folder -eq $repo -and $file.StartsWith('licenses/sinus-webview/')) { "$repo/vendor/sinus-webview/$(Split-Path -Leaf $file)" } else { "$Folder/$file" }
        if ((Get-FileHash -LiteralPath $path).Hash -ne $Hashes[$file]) { throw "Payload mismatch: $file" }
    }
}

function Install-Local($Folder, [switch] $AllowDowngrade) {
    # The legacy installer can migrate a real shortcut even without -Shortcut.
    if ((Test-Path -LiteralPath $legacy) -and (Test-Path -LiteralPath (Join-Path ([Environment]::GetFolderPath('Programs')) 'Pulse.lnk'))) {
        throw 'Run the legacy migration fixture under a disposable account without a Pulse shortcut.'
    }
    & $installer -Local $Folder -AllowDowngrade:$AllowDowngrade
}

function Assert-UserData {
    if ((Get-FileHash -LiteralPath $note).Hash -ne $noteHash -or (Get-FileHash -LiteralPath $profileFile).Hash -ne $profileHash -or
        (Get-FileHash -LiteralPath $prefs).Hash -ne $draftHash) {
        throw 'An unrelated file changed during the update.'
    }
}

try {
    $env:LOCALAPPDATA = "$scratch/local data"
    $env:APPDATA = "$scratch/roaming"
    $programs = "$env:LOCALAPPDATA/Programs"
    $target = "$programs/Sinus"
    $legacy = "$programs/Pulse"
    $hashes = Get-PayloadHashes $Dist
    Assert-Payload $repo $hashes
    # Exercise the prerequisite branch before creating any installation files.
    # Scope the missing-DLL probe to this function and this process only.
    function Test-MissingRuntime {
        function Test-Path {
            param([string] $LiteralPath)
            if ($LiteralPath -ne "$env:SystemRoot\System32\vcruntime140.dll") { throw "Unexpected prerequisite lookup: $LiteralPath" }
            $false
        }
        $failure = ''
        try { & $installer -Local $Dist } catch { $failure = $_.Exception.Message }
        if ($failure -notmatch 'Visual C\+\+' -or $failure -notmatch 'x64' -or [IO.Directory]::Exists($programs)) {
            throw "Missing runtime should stop setup before staging: $failure"
        }
    }
    Test-MissingRuntime
    Write-Output 'Simulated missing VC++ x64 runtime rejected before staging.'
    Install-Local $Dist
    Assert-Payload $target $hashes
    if (!(Get-Content -LiteralPath "$target/LICENSE" -Raw).Contains('GNU AFFERO GENERAL PUBLIC LICENSE') -or
        !(Get-Content -LiteralPath "$target/LICENSE" -Raw).Contains('END OF TERMS AND CONDITIONS') -or
        !(Get-Content -LiteralPath "$target/fonts/google/Kripa/OFL.txt" -Raw).Contains('SIL OPEN FONT LICENSE')) {
        throw 'Invalid license payload.'
    }
    $process = Start-Process "$target/Sinus.exe" -ArgumentList '--agent-help worktree' -WorkingDirectory $scratch -WindowStyle Hidden -PassThru -RedirectStandardOutput "$scratch/guide.json"
    if (!$process.WaitForExit(15000)) { $process.Kill(); throw 'Installed help command timed out.' }
    $guide = Get-Content -LiteralPath "$scratch/guide.json" -Raw | ConvertFrom-Json
    if ($process.ExitCode -ne 0 -or 'worktrees' -notin $guide.topics.id) { throw 'Installed help query failed.' }
    if (Test-Path -LiteralPath "$env:LOCALAPPDATA/Pulse/agreement.txt") { throw 'CLI wrote a license acknowledgment.' }
    Write-Output "Verified $($hashes.Count) files against the checkout and installed help in a separate working directory."

    $note = "$target/assets/my notes.txt"
    $profileFile = "$env:LOCALAPPDATA/Pulse/pulse-history.json"
    [void][IO.Directory]::CreateDirectory("$env:LOCALAPPDATA/Pulse")
    Set-Content -LiteralPath $note -Value 'Local notes'
    Set-Content -LiteralPath $profileFile -Value '{"preferences":{"theme":"Blood"},"rooms":[{"name":"keep"}]}'
    $noteHash = (Get-FileHash $note).Hash
    $profileHash = (Get-FileHash $profileFile).Hash
    $prefs = "$env:LOCALAPPDATA/Pulse/editor-drafts.json"
    Set-Content -LiteralPath $prefs -Value '{"draft":"unsaved edit"}'
    $draftHash = (Get-FileHash $prefs).Hash
    Install-Local $Dist
    Assert-Payload $target $hashes
    Assert-UserData
    Write-Output 'Same-version reinstall and installed license assets passed.'
    if ($hashes.ContainsKey('.sinus-version')) {
        $stamp = "$target/.sinus-version"
        Set-Content -LiteralPath $stamp -Value '99999.0.0'
        $reason = ''
        try { Install-Local $Dist } catch { $reason = $_.Exception.Message }
        if ($reason -notlike '*Downgrade*AllowDowngrade*' -or (Get-Content -LiteralPath $stamp) -ne '99999.0.0') {
            throw "Missing downgrade refusal: $reason"
        }
        Assert-UserData
        $warnings = @(Install-Local $Dist -AllowDowngrade 3>&1 | Where-Object { $_ -is [Management.Automation.WarningRecord] })
        if ($warnings.Count -ne 1 -or $warnings[0].Message -notmatch 'Downgrade') { throw 'Missing downgrade warning.' }
        Assert-Payload $target $hashes
        Assert-UserData
        Write-Output 'Default downgrade refusal and explicit rollback with warning passed.'
    }
    $rejected = "$scratch/invalid checksum"
    [void][IO.Directory]::CreateDirectory($rejected)
    [IO.File]::Copy("$Dist/$archive", "$rejected/$archive")
    Set-Content -LiteralPath "$rejected/SHA256SUMS.txt" -Value "$('0' * 64)  $archive"
    $message = ''
    try { Install-Local $rejected } catch { $message = $_.Exception.Message }
    if ($message -notmatch 'checksum') { throw 'Installer accepted invalid checksum or failed unexpectedly.' }
    Assert-Payload $target $hashes
    Assert-UserData
    Write-Output 'Invalid checksum rejected before replacement.'
    if ($PreviousDist) {
        $earlier = Get-PayloadHashes $PreviousDist -Previous
        if ($earlier['Sinus.exe'] -eq $hashes['Sinus.exe']) { throw 'Downgrade fixture needs a different executable.' }
        Install-Local $PreviousDist -AllowDowngrade
        Assert-Payload $target $earlier
        Assert-UserData
        Install-Local $Dist
        Assert-Payload $target $hashes
        Assert-UserData
        Write-Output 'Earlier build and subsequent upgrade preserved user files.'
    }

    # Create a file/directory conflict after staging. A successful rollback
    # must restore each previously owned file, including the original marker.
    $blocked = "$target/assets/compat/host.cjs"
    [IO.File]::Move($blocked, "$scratch/host.cjs")
    [void][IO.Directory]::CreateDirectory($blocked)
    Set-Content -LiteralPath "$target/Sinus.exe" -Value 'Earlier executable fixture'
    $before = @{}
    foreach ($item in Get-ChildItem -LiteralPath $target -File -Recurse -Force) {
        $before.Add($item.FullName, (Get-FileHash -LiteralPath $item.FullName).Hash)
    }
    $failed = $false
    try { Install-Local $Dist } catch { $failed = $_.Exception.GetBaseException() -is [IO.IOException] }
    if (!$failed -or @(Get-ChildItem -LiteralPath $programs -Force).Count -ne 1) { throw 'Expected a clean rollback after a file collision.' }
    if (@(Get-ChildItem -LiteralPath $target -Recurse -Force -File).Count -ne $before.Count) { throw 'Rollback left unexpected files.' }
    foreach ($file in $before.Keys) {
        if ((Get-FileHash -LiteralPath $file).Hash -ne $before[$file]) { throw "Rollback changed $file" }
    }
    Assert-UserData
    [IO.Directory]::Delete($blocked)
    [IO.File]::Move("$scratch/host.cjs", $blocked)
    Install-Local $Dist
    Assert-Payload $target $hashes
    Assert-UserData
    Write-Output 'Forced replacement failure, rollback and retry passed.'

    [IO.Directory]::Move($target, "$scratch/previous test")
    $note = "$scratch/previous test/assets/my notes.txt"
    [void][IO.Directory]::CreateDirectory($legacy)
    Set-Content "$legacy/.pulse-installed" 'Pulse'
    Set-Content "$legacy/Pulse.exe" 'Legacy fixture'
    Set-Content "$legacy/keep.txt" 'User data'
    Install-Local $Dist
    if ((Test-Path "$legacy/Pulse.exe") -or (Test-Path "$legacy/.pulse-installed") -or (Get-Content "$legacy/keep.txt") -ne 'User data') {
        throw 'Legacy upgrade left stale files or lost user data.'
    }
    Assert-Payload $target $hashes
    Assert-UserData
    Write-Output 'Legacy upgrade preserved unrelated files.'
} finally {
    $env:LOCALAPPDATA = $originalLocal
    $env:APPDATA = $originalRoaming
    [IO.Directory]::Delete($scratch, $true)
}
