#requires -Version 7.4
[CmdletBinding()]
param(
    [ValidateSet('Start','Stop')][string]$Action = 'Start',
    [ValidateSet('Windows','LinuxDocker')][string]$Platform = 'Windows',
    [guid]$SessionId = [guid]::Empty,
    [string]$Image,
    [switch]$ReleaseRunner,
    [string]$Archive,
    [ValidateRange(1,240)][int]$MaxMinutes = 90,
    [switch]$Execute
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/common.ps1"
if ($Action -eq 'Start' -and $SessionId -eq [guid]::Empty) { $SessionId = [guid]::NewGuid() }
$root = Get-RehearsalRoot $SessionId
$idText = $SessionId.ToString('N')
$name = "sinus-rehearsal-$idText"
$asset = Get-RehearsalArchive $Platform
if ($ReleaseRunner -and ($Platform -ne 'LinuxDocker' -or $Action -ne 'Start')) { throw '-ReleaseRunner applies to LinuxDocker Start only.' }
$osLabel = if ($Platform -eq 'Windows') { 'Windows' } else { 'Linux' }
$role = if ($ReleaseRunner) { 'release' } else { 'build' }
# GitHub matches any listener with a superset of a job's required labels.
$route = if ($ReleaseRunner) { 'pulse-release' } else { 'pulse' }
$labels = @('self-hosted',$osLabel,'X64',$route)
if ($Action -eq 'Stop') {
    $plan = Get-StopPlan $SessionId
    if (!$Execute) { return $plan }
    if (!$plan.hasState) { Write-Output "Session $idText has no local state."; return }
}
if (!$Execute) {
    [pscustomobject]@{ action=$Action; execute=$false; repository=$RunnerRepository; platform=$Platform
        session=$idText; directory=$root; name=$name; archive=$asset; sha256=$RunnerHashes[$Platform]; labels=$labels }
    return
}
if ($Action -eq 'Start' -and $Platform -eq 'Windows') {
    if (!$IsWindows -or [Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') { throw 'Use a dedicated Windows x64 build VM.' }
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    if ([Security.Principal.WindowsPrincipal]::new($identity).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Run the native listener under a dedicated standard Windows account.'
    }
}
if ($Action -eq 'Start' -and $Platform -eq 'LinuxDocker') {
    if ($Image -cnotmatch '^sha256:[0-9a-f]{64}$') { throw 'Supply a local trusted toolchain image by immutable sha256 image ID.' }
    Assert-LocalDocker
    $meta = & docker image inspect $Image | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $meta.Os -ne 'linux' -or $meta.Architecture -ne 'amd64' -or $meta.Id -cne $Image) {
        throw 'Local Linux amd64 toolchain image unavailable.'
    }
}
$lockPath = Join-Path $root 'controller.lock'
$AdminToken = $null
if ($Action -eq 'Stop') {
    try { $lock = [IO.File]::Open($lockPath,'OpenOrCreate','ReadWrite','None') }
    catch [IO.IOException] {
        $signal = Join-Path $root 'stop.request'
        if (!(Test-Path -LiteralPath $signal)) {
            try { [IO.File]::Open($signal,'CreateNew','Write','None').Dispose() }
            catch [IO.IOException] { if (!(Test-Path -LiteralPath $signal)) { throw } }
        }
        $deadline = [DateTime]::UtcNow.AddMinutes(2)
        while ((Test-Path -LiteralPath $root) -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Seconds 1 }
        if (Test-Path -LiteralPath $root) { throw 'Stop requested. Inspect the controller and retry Stop for recovery.' }
        return
    }
    try {
        if ($plan.registrationRequested) {
            $AdminToken = Read-Host 'Repository-scoped GitHub administration token for cleanup' -AsSecureString
        }
        Finish-Rehearsal
    } finally { $lock.Dispose(); if ($AdminToken) { $AdminToken.Dispose() } }
    Remove-FinishedSession
    return
}
Assert-NoLinkedDirectory $root
$null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($root))
$null = New-Item -ItemType Directory -Path $root -ErrorAction Stop
if (!$IsWindows) { [IO.File]::SetUnixFileMode($root,[IO.UnixFileMode]'UserRead,UserWrite,UserExecute') }
$lock = [IO.File]::Open($lockPath,'CreateNew','ReadWrite','None')
[IO.File]::WriteAllText((Join-Path $root 'session.json'),(@{id=$idText;repository=$RunnerRepository;platform=$Platform;route=$route}|ConvertTo-Json -Compress))
Write-Output "Session $idText. To stop: ./scripts/runners/runner.ps1 -Action Stop -SessionId $idText -Execute"
$listener = $null
$clean = $false
try {
    $file = Join-Path $root 'archive'
    if ($Archive) { Copy-Item -LiteralPath $Archive -Destination $file }
    else { Invoke-WebRequest -Uri "https://github.com/actions/runner/releases/download/v$RunnerVersion/$asset" -OutFile $file }
    Assert-RunnerArchive $file $Platform
    if ($Platform -eq 'Windows') {
        $payload = Join-Path $root 'payload'
        [IO.Compression.ZipFile]::ExtractToDirectory($file,$payload)
        $info = New-PrivateProcess (Join-Path $payload 'bin/Runner.Listener.exe') @('run')
        $info.WorkingDirectory = $payload
        foreach ($key in @('BLOOD_SCANNER_WINDOWS_BIN','BLOOD_SCANNER_WINDOWS_SHA256')) {
            $value = [Environment]::GetEnvironmentVariable($key)
            if ($value) { $info.Environment[$key] = $value }
        }
    } else {
        if ($file.Contains(',')) { throw 'Docker bind mount cannot represent a comma in the archive path.' }
        $setup = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'linux-entrypoint.sh')).Replace([string][char]13,'')
        $docker = (Get-Command docker -CommandType Application | Select-Object -First 1).Source
        $flags = @('run','--rm','--pull=never','--platform','linux/amd64','--cap-drop=ALL',
            '--security-opt=no-new-privileges','--log-driver=none','--entrypoint','/bin/bash',
            '--mount',"type=bind,src=$file,dst=/tmp/sinus-actions-runner.tgz,readonly")
        $entry = @($Image,'-c',$setup,'sinus-runner',$role)
        & $docker @flags --network none @entry check
        if ($LASTEXITCODE -ne 0) { throw "The offline $role runner preflight failed." }
        $argv = $flags + @('--name',$name,'--label',"sinus.rehearsal=$idText",'--interactive') + $entry
        $info = New-PrivateProcess $docker $argv
        $info.RedirectStandardInput = $true
    }
    $AdminToken = Read-Host 'Short-lived GitHub administration token scoped to private CoreyRo/Sinus' -AsSecureString
    Assert-PrivateDestination (Invoke-RunnerApi GET "repos/$RunnerRepository" '')
    [IO.File]::WriteAllText((Join-Path $root 'registration.requested'),'requested')
    $body = @{name=$name;runner_group_id=1;labels=$labels;work_folder='_work'} | ConvertTo-Json -Compress
    $jit = Invoke-RunnerApi POST "repos/$RunnerRepository/actions/runners/generate-jitconfig" $body
    if ($jit.runner.name -cne $name -or [long]$jit.runner.id -lt 1 -or !(Test-RunnerRoute $jit.runner.labels $route) -or
        [string]::IsNullOrWhiteSpace($jit.encoded_jit_config)) { throw 'Unexpected registration identity or runner role.' }
    [IO.File]::WriteAllText((Join-Path $root 'registration-id'),[string]$jit.runner.id)
    if ($Platform -eq 'Windows') { $info.Environment['ACTIONS_RUNNER_INPUT_JITCONFIG'] = $jit.encoded_jit_config }
    $listener = [Diagnostics.Process]::Start($info)
    if ($Platform -eq 'LinuxDocker') { $listener.StandardInput.WriteLine($jit.encoded_jit_config); $listener.StandardInput.Close() }
    $jit = $null
    $null = $info.Environment.Remove('ACTIONS_RUNNER_INPUT_JITCONFIG')
    $deadline = [DateTime]::UtcNow.AddMinutes($MaxMinutes)
    while (!$listener.WaitForExit(500)) {
        if (Test-Path -LiteralPath (Join-Path $root 'stop.request')) { break }
        if ([DateTime]::UtcNow -ge $deadline) { throw "Runner exceeded its $MaxMinutes minute limit." }
    }
    if ($listener.HasExited -and $listener.ExitCode -ne 0) { throw "Runner exited with code $($listener.ExitCode)." }
} finally {
    try {
        if ($listener -and !$listener.HasExited) { $listener.Kill($true); $listener.WaitForExit() }
        Finish-Rehearsal
        $clean = $true
    } finally {
        if ($listener) { $listener.Dispose() }
        if ($AdminToken) { $AdminToken.Dispose() }
        $lock.Dispose()
        if ($clean) { Remove-FinishedSession }
        else { Write-Warning "Cleanup incomplete. Retry Stop for session $idText." }
    }
}
