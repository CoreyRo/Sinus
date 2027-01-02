#Requires -Version 7.3
param(
    [Parameter(Mandatory)] [ValidateSet('Sinus','Serum')] [string] $Product,
    [Parameter(Mandatory)] [string] $CandidateDist,
    [Parameter(Mandatory)] [version] $CandidateVersion,
    [ValidateSet('Inspect','Hosted')] [string] $Mode = 'Inspect'
)
$ErrorActionPreference = 'Stop'
$previous = if ($Product -eq 'Sinus') {
    @{
        Version = '0.2.0'
        Setup = 'adfa58501190bd10cde639f3eddc39f6757468dc355e9e20beee74cd5ede0dd2'
        Zip = '5b97e93d3fe93587512249641197abb7cca375ed0a421a928ba0fbba147ef41c'
        Id = 'CoreyRo.Pulse.Desktop_is1'
        Profile = 'Pulse/pulse-history.json'
    }
} else {
    @{
        Version = '0.1.0'
        Setup = 'b5feed272bf8c64eb931736796bd31c771ffed6c323e94c04ac603c60e5586e4'
        Zip = '0a7a347d673e0501442de2803176bb2cd4927c74957e32982b91a98a4004b54a'
        Id = 'CoreyRo.Serum.Desktop_is1'
        Profile = 'Serum/editor.json'
    }
}
$setupName = "$Product-Setup-windows-x86_64.exe"
$zipName = "$Product-windows-x86_64.zip"
function Read-Package([string] $Dist, [version] $Version) {
    $setup = Get-Item -LiteralPath (Join-Path $Dist $setupName)
    if ([version]$setup.VersionInfo.FileVersion -ne [version]"$Version.0") { throw "Unexpected setup version for $Version." }
    $archive = Get-Item -LiteralPath (Join-Path $Dist $zipName)
    $files = [Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
    $zip = [IO.Compression.ZipFile]::OpenRead($archive.FullName)
    try {
        foreach ($entry in $zip.Entries) {
            if (!$entry.Name) { continue }
            if (!$entry.FullName.StartsWith("$Product/",[StringComparison]::Ordinal)) { throw 'Unexpected ZIP root.' }
            $relative = $entry.FullName.Substring($Product.Length + 1)
            if ($relative -notmatch '^[a-zA-Z0-9._ /-]+$' -or $relative -match '(^|/)(\.{1,2}|)(/|$)') {
                throw "Unexpected ZIP path: $relative"
            }
            $stream = $entry.Open()
            try { $files.Add($relative,[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream))) }
            finally { $stream.Dispose() }
        }
    } finally { $zip.Dispose() }
    if (!$files.ContainsKey("$Product.exe") -or !$files.ContainsKey('LICENSE')) { throw 'Incomplete ZIP.' }
    $setupHash = (Get-FileHash -LiteralPath $setup.FullName).Hash
    $zipHash = (Get-FileHash -LiteralPath $archive.FullName).Hash
    Write-Host "$Product $Version - setup $setupHash, ZIP $zipHash, $($files.Count) payload files."
    return @{ Setup = $setup.FullName; SetupHash = $setupHash; ZipHash = $zipHash; Files = $files; Version = $Version }
}
function Assert-Payload($Package, [string] $Folder) {
    foreach ($entry in $Package.Files.GetEnumerator()) {
        if ((Get-FileHash -LiteralPath (Join-Path $Folder $entry.Key)).Hash -ne $entry.Value) {
            throw "Installed file differs: $($entry.Key)"
        }
    }
}
$candidate = Read-Package $CandidateDist $CandidateVersion
if ($Mode -eq 'Inspect') { return }
if (!$IsWindows -or $env:GITHUB_ACTIONS -cne 'true' -or $env:SETUP_QA_RUNNER -cne 'github-hosted' -or
    $env:RUNNER_OS -cne 'Windows' -or $env:RUNNER_ARCH -cne 'X64' -or !$env:ImageVersion -or
    !$env:RUNNER_TEMP -or $env:LOCALAPPDATA -ne [Environment]::GetFolderPath('LocalApplicationData')) {
    throw 'Native setup QA requires a disposable GitHub-hosted Windows x64 runner.'
}
if ($CandidateVersion -le [version]$previous.Version) { throw 'Candidate must upgrade the pinned release.' }
$app = Join-Path $env:LOCALAPPDATA "Programs/$Product Desktop"
$profile = Join-Path $env:LOCALAPPDATA $previous.Profile
$registration = "HKCU:/Software/Microsoft/Windows/CurrentVersion/Uninstall/$($previous.Id)"
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) "$Product Desktop/$Product.lnk"
foreach ($path in $app,$registration,$profile,$shortcut) {
    if (Test-Path -LiteralPath $path) { throw "Expected a clean runner: $path" }
}
$scratch = New-Item -ItemType Directory -Path (Join-Path $env:RUNNER_TEMP "setup-qa-$([guid]::NewGuid())")
& gh release download "v$($previous.Version)" --repo "CoreyRo/$Product" --pattern $setupName --pattern $zipName --dir $scratch.FullName
if ($LASTEXITCODE) { throw 'Failed to fetch prior release.' }
$baseline = Read-Package $scratch.FullName $previous.Version
if ($baseline.SetupHash -ne $previous.Setup -or $baseline.ZipHash -ne $previous.Zip) { throw 'Prior release hashes differ from the pinned assets.' }
function Invoke-Inno([string] $Program, [string] $Stage, [switch] $Install) {
    $log = Join-Path $scratch.FullName "$Stage.log"
    $arguments = @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART',"/LOG=`"$log`"")
    if ($Install) { $arguments += @('/CURRENTUSER','/TASKS=startmenu') }
    $process = Start-Process -FilePath $Program -ArgumentList $arguments -PassThru -WindowStyle Hidden
    if (!$process.WaitForExit(180000)) { throw "$Stage timed out." }
    if ($process.ExitCode) {
        if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log -Tail 20 | Write-Host }
        throw "$Stage failed with exit $($process.ExitCode)."
    }
}
function Assert-Installed($Package) {
    $registered = Get-ItemProperty -LiteralPath $registration
    if ([version]$registered.DisplayVersion -ne $Package.Version -or $registered.InstallLocation.TrimEnd('\') -ne $app.Replace('/','\')) {
        throw 'Unexpected setup registration.'
    }
    $marker = Join-Path $app ".$($Product.ToLowerInvariant())-inno-install"
    if ((Get-Content -LiteralPath $marker -Raw).Trim() -cne "CoreyRo/$Product") { throw 'Wrong owner marker.' }
    if (!(Test-Path -LiteralPath $shortcut -PathType Leaf)) { throw 'Start menu shortcut missing.' }
    Assert-Payload $Package $app
}
function Remove-TestInstall([string] $Stage) {
    $uninstaller = Join-Path $app 'unins000.exe'
    $registeredCommand = (Get-ItemProperty -LiteralPath $registration).UninstallString
    if ($registeredCommand.Trim('"') -ne $uninstaller.Replace('/','\')) { throw 'Unexpected uninstaller path.' }
    Invoke-Inno $uninstaller $Stage
    for ($i = 0; $i -lt 50 -and (Test-Path -LiteralPath $app); $i++) { Start-Sleep -Milliseconds 200 }
    foreach ($path in $registration,$app,$shortcut) {
        if (Test-Path -LiteralPath $path) { throw "$Stage left $path." }
    }
}
Invoke-Inno $candidate.Setup Fresh -Install
Assert-Installed $candidate
Remove-TestInstall FreshRemoval
Invoke-Inno $baseline.Setup Prior -Install
Assert-Installed $baseline
[IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($profile)) | Out-Null
[IO.File]::WriteAllText($profile,'{"qa":"preserve exact user bytes"}')
$profileHash = (Get-FileHash -LiteralPath $profile).Hash
foreach ($stage in 'Upgrade','Reinstall') {
    Invoke-Inno $candidate.Setup $stage -Install
    Assert-Installed $candidate
    if ((Get-FileHash -LiteralPath $profile).Hash -ne $profileHash) { throw "$stage changed user data." }
}
Remove-TestInstall UpgradeRemoval
if ((Get-FileHash -LiteralPath $profile).Hash -ne $profileHash) { throw 'Uninstall changed user data.' }
Write-Output "$Product native fresh install, removal, upgrade from $($previous.Version), reinstall and removal passed."
