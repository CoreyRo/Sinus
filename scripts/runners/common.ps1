# Requires PowerShell 7.4+. Used only by the repository's runner rehearsal commands.
$RunnerRepository = 'CoreyRo/Sinus'
$RunnerVersion = '2.339.1'
$RunnerHashes = @{
    Windows = 'f9db00513c1fd98332b2a58c3a4ddc9598074e90f729f465c71a3057048ec54d'
    LinuxDocker = '54f810059f43463d2caf9d57fec2fc04fab8f57fd207c6d77be57ff7f07ba11f'
}

function Get-RehearsalArchive($Platform) {
    if ($Platform -ceq 'Windows') { return "actions-runner-win-x64-$RunnerVersion.zip" }
    if ($Platform -ceq 'LinuxDocker') { return "actions-runner-linux-x64-$RunnerVersion.tar.gz" }
    throw 'Unknown runner platform.'
}

function Assert-RunnerArchive($Path, $Platform) {
    if ((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -ine $RunnerHashes[$Platform]) {
        throw 'Runner archive checksum mismatch.'
    }
}

function Assert-PrivateDestination($Repo) {
    if ($Repo.full_name -cne $RunnerRepository -or $Repo.private -isnot [bool] -or !$Repo.private -or $Repo.archived) {
        throw 'The destination must be the active private CoreyRo/Sinus repository.'
    }
}

function Get-RehearsalRoot([guid]$Id) {
    if ($Id -eq [guid]::Empty) { throw 'Supply the session ID printed by Start.' }
    $base = [Environment]::GetFolderPath('LocalApplicationData')
    if (!$base -or ![IO.Path]::IsPathFullyQualified($base)) { throw 'Local application data directory unavailable.' }
    Join-Path $base 'SinusRunnerRehearsal' $Id.ToString('N')
}

function Assert-NoLinkedDirectory([string]$Path) {
    $current = [IO.DirectoryInfo]::new($Path)
    while ($null -ne $current) {
        if ($current.Exists -and ($current.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Runner state path includes a symbolic link or junction.'
        }
        $current = $current.Parent
    }
}

function Assert-OwnedSession([guid]$Id) {
    $root = Get-RehearsalRoot $Id
    Assert-NoLinkedDirectory $root
    $marker = Get-Item -LiteralPath (Join-Path $root 'session.json') -Force
    if ($marker.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked state marker.' }
    $m = Get-Content -Raw -LiteralPath $marker.FullName | ConvertFrom-Json
    if ($m.id -cne $Id.ToString('N') -or $m.repository -cne $RunnerRepository -or $m.platform -cnotin @('Windows','LinuxDocker')) {
        throw 'Directory does not belong to this runner rehearsal.'
    }
    # Sessions created before separate draft routing always carried pulse.
    if ($m.PSObject.Properties.Name -cnotcontains 'route') {
        $m | Add-Member NoteProperty route 'pulse'
    }
    if ($m.route -isnot [string] -or $m.route -cnotin @('pulse','pulse-release') -or
        ($m.route -ceq 'pulse-release' -and $m.platform -cne 'LinuxDocker')) {
        throw 'Invalid session routing label.'
    }
    return $m
}

function Get-StopPlan([guid]$Id) {
    $directory = Get-RehearsalRoot $Id
    Assert-NoLinkedDirectory $directory
    $exists = Test-Path -LiteralPath $directory
    if ($exists) {
        $state = Assert-OwnedSession $Id
        foreach ($control in @('controller.lock','stop.request','registration.requested','registration-id')) {
            $item = Get-Item -LiteralPath (Join-Path $directory $control) -Force -ErrorAction SilentlyContinue
            if ($item -and ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint))) {
                throw 'Unexpected session control file.'
            }
        }
    }
    [pscustomobject]@{
        action='Stop'; execute=$false; repository=$RunnerRepository; session=$Id.ToString('N')
        directory=$directory; name="sinus-rehearsal-$($Id.ToString('N'))"; hasState=$exists
        platform=if ($exists) { $state.platform }
        registrationRequested=$exists -and (Test-Path -LiteralPath (Join-Path $directory 'registration.requested'))
    }
}

function New-PrivateProcess([string]$Program,[string[]]$Arguments) {
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $Program
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.Environment.Clear()
    foreach ($key in @('PATH','SystemRoot','WINDIR','ComSpec','PATHEXT','TEMP','TMP','APPDATA','LOCALAPPDATA','USERPROFILE','HOME','HOMEDRIVE','HOMEPATH','ProgramFiles','ProgramFiles(x86)','ProgramW6432','ProgramData','LANG','LC_ALL','PROCESSOR_ARCHITECTURE')) {
        $value = [Environment]::GetEnvironmentVariable($key)
        if ($value) { $info.Environment[$key] = $value }
    }
    foreach ($arg in $Arguments) { $info.ArgumentList.Add($arg) }
    return $info
}

function Invoke-RunnerApi([string]$Method,[string]$Endpoint,[string]$Body) {
    $gh = (Get-Command gh -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    $argv = @('api','--hostname','github.com','--method',$Method,$Endpoint)
    if ($Body) { $argv += '--input','-' }
    $info = New-PrivateProcess $gh $argv
    $info.Environment['GH_TOKEN'] = [Net.NetworkCredential]::new('', $AdminToken).Password
    $info.Environment['GH_PROMPT_DISABLED'] = '1'
    $info.Environment['GH_CONFIG_DIR'] = Join-Path $root 'gh-empty'
    $info.Environment['GH_NO_UPDATE_NOTIFIER'] = '1'
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $proc = [Diagnostics.Process]::Start($info)
    try {
        $stdout = $proc.StandardOutput.ReadToEndAsync()
        $stderr = $proc.StandardError.ReadToEndAsync()
        if ($Body) { $proc.StandardInput.Write($Body) }
        $proc.StandardInput.Close()
        if (!$proc.WaitForExit(45000)) { $proc.Kill($true); throw 'GitHub runner API timed out.' }
        $null = $stderr.GetAwaiter().GetResult()
        if ($proc.ExitCode -ne 0) { throw "GitHub rejected the runner API request ($Method)." }
        $raw = $stdout.GetAwaiter().GetResult()
        if ($raw.Trim()) { return ($raw | ConvertFrom-Json -Depth 20) }
    } finally {
        $null = $info.Environment.Remove('GH_TOKEN')
        $proc.Dispose()
    }
}

function Test-RunnerRoute($Labels, [string]$Route) {
    # GitHub matches labels case-insensitively. Never let one listener serve both roles.
    $roles = @($Labels | Where-Object { $_.name -in @('pulse', 'pulse-release') })
    return $roles.Count -eq 1 -and $roles[0].name -ceq $Route
}

function Get-ExactRegistration([string]$Name,[long]$ExpectedId = 0,[string]$Route = 'pulse') {
    # Name lookup also recovers when provisioning succeeded but the response was lost.
    $data = Invoke-RunnerApi GET "repos/$RunnerRepository/actions/runners?name=$Name&per_page=100" ''
    $matches = @($data.runners | Where-Object { $_ -and $_.name -ceq $Name })
    if ($matches.Count -gt 1) { throw 'Ambiguous runner identity. Inspect repository runner settings.' }
    if ($matches.Count -eq 1) {
        $item = $matches[0]
        $wrongId = $ExpectedId -gt 0 -and [long]$item.id -ne $ExpectedId
        # Lost provisioning responses leave no ID. Never take a live runner by name alone.
        if ($ExpectedId -eq 0 -and ($item.status -cne 'offline' -or $item.busy -isnot [bool] -or $item.busy)) {
            throw 'Registration has no recorded ID and is not confirmed offline and idle. Retry Stop later.'
        }
        $unverifiedType = if ($null -eq $item.ephemeral) { $ExpectedId -le 0 } else { $item.ephemeral -isnot [bool] -or !$item.ephemeral }
        if ([long]$item.id -lt 1 -or $wrongId -or $unverifiedType -or !(Test-RunnerRoute $item.labels $Route)) {
            throw 'Refusing to remove a mismatched runner.'
        }
        return $item
    }
}

function Assert-LocalDocker {
    if ($env:DOCKER_HOST -or $env:DOCKER_CONTEXT -or $env:DOCKER_CONFIG) { throw "Use a local Docker context without environment overrides." }
    $endpoint = & docker context inspect --format "{{.Endpoints.docker.Host}}"
    if ($LASTEXITCODE -ne 0 -or $endpoint -notmatch '^(unix:///|npipe:////\./pipe/)') { throw "Select a local Linux Docker daemon." }
}

function Stop-OwnedContainer([string]$Name,[string]$IdText) {
    Assert-LocalDocker
    $found = @(& docker ps -a --no-trunc --filter "name=^/${Name}$" --filter "label=sinus.rehearsal=$IdText" --format '{{.ID}}')
    if ($LASTEXITCODE -ne 0) { throw 'Could not inspect the local Docker daemon.' }
    if ($found.Count -eq 0) { return }
    if ($found.Count -ne 1 -or $found[0] -cnotmatch '^[0-9a-f]{64}$') { throw 'Ambiguous rehearsal container.' }
    & docker stop --time 20 $found[0] | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not stop the owned container.' }
}

function Finish-Rehearsal {
    $state = Assert-OwnedSession $SessionId
    if ($state.platform -eq 'LinuxDocker') { Stop-OwnedContainer $name $idText }
    if ($state.platform -eq 'Windows') {
        $exe = [IO.Path]::GetFullPath((Join-Path $root 'payload/bin/Runner.Listener.exe'))
        foreach ($p in @(Get-Process -Name 'Runner.Listener' -ErrorAction SilentlyContinue)) {
            if ($p.Path -and [string]::Equals($p.Path,$exe,[StringComparison]::OrdinalIgnoreCase)) {
                $p.Kill($true)
                if (!$p.WaitForExit(30000)) { throw 'The owned listener is still running.' }
            }
        }
    }
    foreach ($leaf in @('payload','archive','gh-empty')) {
        $target = [IO.Path]::GetFullPath((Join-Path $root $leaf))
        if ([IO.Path]::GetDirectoryName($target) -cne $root) { throw 'Unexpected session payload path.' }
        $item = Get-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue
        if ($item) {
            if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected linked session payload.' }
            Remove-Item -LiteralPath $target -Recurse -Force -ErrorAction Stop
        }
    }
    if (Test-Path -LiteralPath (Join-Path $root 'registration.requested')) {
        Assert-PrivateDestination (Invoke-RunnerApi GET "repos/$RunnerRepository" '')
        $record = Join-Path $root 'registration-id'
        $expected = if (Test-Path -LiteralPath $record) { [long](Get-Content -LiteralPath $record -Raw) } else { 0 }
        if ((Test-Path -LiteralPath $record) -and $expected -lt 1) { throw 'Invalid session registration ID.' }
        $registered = Get-ExactRegistration $name $expected $state.route
        if ($registered) { $null = Invoke-RunnerApi DELETE "repos/$RunnerRepository/actions/runners/$([long]$registered.id)" '' }
    }
}
function Remove-FinishedSession {
    $null = Assert-OwnedSession $SessionId
    $target = [IO.Path]::GetFullPath($root)
    if ([IO.Path]::GetFileName($target) -cne $idText -or [IO.Path]::GetFileName([IO.Path]::GetDirectoryName($target)) -cne 'SinusRunnerRehearsal') {
        throw 'Unexpected session directory.'
    }
    $children = @(Get-ChildItem -LiteralPath $target -Force)
    foreach ($child in $children) {
        if ($child.PSIsContainer -or $child.Name -cnotin @('session.json','controller.lock','stop.request','registration.requested','registration-id')) {
            throw 'Unexpected state file. Inspect the session directory before removal.'
        }
    }
    foreach ($child in $children) { Remove-Item -LiteralPath $child.FullName -Force }
    [IO.Directory]::Delete($target,$false)
}
