#requires -Version 7.4
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/common.ps1"

function Assert-True($Value,[string]$Reason) { if (!$Value) { throw $Reason } }
function Assert-Rejected([scriptblock]$Step,[string]$Reason) {
    try { & $Step | Out-Null } catch { return }
    throw $Reason
}
$start = & "$PSScriptRoot/runner.ps1" -Platform Windows -Archive 'nonexistent-fixture.zip'
$dockerPlan = & "$PSScriptRoot/runner.ps1" -Platform LinuxDocker -Image mock
$releasePlan = & "$PSScriptRoot/runner.ps1" -Platform LinuxDocker -ReleaseRunner
Assert-True ('pulse-release' -cnotin $dockerPlan.labels -and 'pulse-release' -cin $releasePlan.labels) 'Draft routing must be opt-in.'
Assert-True ('pulse' -cnotin $releasePlan.labels) 'A draft runner can accept a regular build.'
$workflow = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../../.github/workflows/build.yml') -Raw
$linuxWorkflow = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../../.github/workflows/linux.yml') -Raw
Assert-True ($linuxWorkflow.Contains("github.repository == 'CoreyRo/Sinus' && github.event.repository.private == true && github.ref == 'refs/heads/main'") -and
    $linuxWorkflow.Contains('  workflow_dispatch:') -and $linuxWorkflow.Contains('  workflow_call:') -and
    $linuxWorkflow.Contains('  contents: read') -and $linuxWorkflow -cnotmatch 'contents: write|secrets:|draft_release|gh release|pulse-release') 'Linux verification must stay private and read-only.'
$routing = @{}
foreach ($job in @('windows','linux','draft-release')) {
    $definition = [regex]::Match($workflow,"(?ms)^  ${job}:\r?\n(.*?)(?=^  [a-z-]+:|\z)").Groups[1].Value
    if ($job -eq 'linux') {
        Assert-True ($definition.Contains('needs: windows') -and $definition.Contains('uses: ./.github/workflows/linux.yml') -and
            !$definition.Contains('secrets:')) 'The full build must run the same Linux checks after Windows without inherited secrets.'
        $definition = $linuxWorkflow
    }
    $required = [regex]::Match($definition,'(?m)^    runs-on: \[([^\]]+)\]').Groups[1].Value -split ',\s*'
    $routing[$job] = $required
    $plan = switch ($job) { 'windows' { $start } 'linux' { $dockerPlan } 'draft-release' { $releasePlan } }
    Assert-True (($required -join ',') -ceq ($plan.labels -join ',')) "Listener labels disagree with workflow job $job."
    if ($job -eq 'draft-release') {
        $draftGuard = [regex]::Match($definition,'(?m)^    if: (.+)$').Groups[1].Value.Trim()
        $draftNeeds = [regex]::Match($definition,'(?m)^    needs: \[([^\]]+)\]').Groups[1].Value -split ',\s*'
        Assert-True (($draftNeeds -join ',') -ceq 'windows,linux' -and $definition.Contains('--draft --target "$GITHUB_SHA"')) 'Draft must require both builds and target the tested SHA.'
    }
}

# Match the checked-in conjunction explicitly. Never evaluate workflow text as code.
Assert-True ($workflow -cmatch '(?m)^      draft_release:\r?\n        description: [^\r\n]+\r?\n        type: boolean\r?\n        default: false\r?$') 'Draft input must default to false.'
$rules = $draftGuard -split ' && '
$cases = @(
    @{case='private manual request'; expect=$true}
    @{case='push'; event='push'}
    @{case='draft unchecked'; requested=$false}
    @{case='foreign repository'; repo='other/Sinus'}
    @{case='public repository'; visibility=$false}
    @{case='other branch'; ref='refs/heads/feature'}
    @{case='tag'; ref='refs/tags/v0.2.0'}
    @{case='pending Windows'; windows='queued'}
    @{case='pending Linux'; linux='in_progress'}
    @{case='failed Windows'; windows='failure'}
    @{case='skipped Linux'; linux='skipped'}
    @{case='cancelled Linux'; linux='cancelled'}
    @{case='ordinary Linux runner'; plan=$dockerPlan}
    @{case='ordinary Windows runner'; plan=$start}
)
foreach ($case in $cases) {
    $inputData = @{event='workflow_dispatch'; requested=$true; repo='CoreyRo/Sinus'; visibility=$true
        ref='refs/heads/main'; windows='success'; linux='success'; plan=$releasePlan; expect=$false}
    foreach ($key in $case.Keys) { $inputData[$key] = $case[$key] }
    $checks = @{
        "github.event_name == 'workflow_dispatch'" = $inputData.event -ceq 'workflow_dispatch'
        'inputs.draft_release' = $inputData.requested
        "github.repository == 'CoreyRo/Sinus'" = $inputData.repo -ceq 'CoreyRo/Sinus'
        'github.event.repository.private == true' = $inputData.visibility
        "github.ref == 'refs/heads/main'" = $inputData.ref -ceq 'refs/heads/main'
    }
    Assert-True ($rules.Count -eq $checks.Count -and @($rules | Sort-Object -Unique).Count -eq $checks.Count) 'Unexpected draft eligibility terms.'
    foreach ($rule in $rules) { Assert-True ($checks.ContainsKey($rule)) 'Unknown draft eligibility condition.' }
    $ineligible = @($rules | Where-Object { !$checks[$_] })
    $unfinished = @($draftNeeds | Where-Object { $inputData[$_] -cne 'success' })
    $missing = @($routing['draft-release'] | Where-Object { $_ -cnotin $inputData.plan.labels })
    $eligible = !$ineligible.Count -and !$unfinished.Count -and !$missing.Count
    Assert-True ($eligible -eq $inputData.expect) "Unexpected draft eligibility for $($case.case)."
}
Write-Output "Passed $($cases.Count) offline draft routing cases."
Assert-Rejected { & "$PSScriptRoot/runner.ps1" -Platform Windows -ReleaseRunner } 'Native Windows requested a Linux release registration.'
$stop = & "$PSScriptRoot/runner.ps1" -Action Stop -SessionId $start.session
Assert-True (!$start.execute -and !$dockerPlan.execute -and !$stop.execute) 'Commands must default to a plan.'
Assert-True (!(Test-Path -LiteralPath $start.directory) -and !(Test-Path -LiteralPath $dockerPlan.directory)) 'Dry run created state.'
Assert-True ($start.repository -ceq 'CoreyRo/Sinus' -and $stop.name -ceq $start.name) 'Wrong scope.'
Assert-True ($start.archive -ceq 'actions-runner-win-x64-2.339.1.zip' -and $dockerPlan.archive.EndsWith('.tar.gz')) 'Wrong assets.'
Assert-Rejected { & "$PSScriptRoot/runner.ps1" -Action Stop } 'Stop accepted a missing ID.'
Assert-Rejected { & "$PSScriptRoot/runner.ps1" -Platform LinuxDocker -Image tag -Execute } 'Mutable image tag was accepted.'
Assert-Rejected { Assert-RunnerArchive $PSCommandPath Windows } 'Modified archive was accepted.'
Assert-PrivateDestination ([pscustomobject]@{full_name='CoreyRo/Sinus';private=$true;archived=$false})
foreach ($bad in @(@{full_name='other/Sinus';private=$true},@{full_name='CoreyRo/Sinus';private=$false},@{full_name='CoreyRo/Sinus';private='true'},@{full_name='CoreyRo/Sinus';private=$true;archived=$true})) {
    Assert-Rejected { Assert-PrivateDestination ([pscustomobject]$bad) } 'Unsafe destination was accepted.'
}
$info = New-PrivateProcess 'fake' @('run')
foreach ($secret in @('GH_TOKEN','GITHUB_TOKEN','GIT_ASKPASS','SSH_AUTH_SOCK','ACTIONS_RUNNER_INPUT_JITCONFIG','ACTIONS_STEP_DEBUG','NODE_OPTIONS','BASH_ENV')) {
    Assert-True (!$info.Environment.ContainsKey($secret)) "Private process inherited $secret."
}
$name = $start.name
$fixture = [pscustomobject]@{id=42;name=$name;labels=@([pscustomobject]@{name='pulse'});ephemeral=$true;status='offline';busy=$false}
function Invoke-RunnerApi($Method,$Endpoint,$Body) {
    Assert-True ($Method -ceq 'GET' -and $Endpoint -ceq "repos/CoreyRo/Sinus/actions/runners?name=$name&per_page=100") 'Unexpected cleanup lookup.'
    return @{runners=$fixtures}
}
$fixtures = @($fixture)
Assert-True ((Get-ExactRegistration $name).id -eq 42) 'Owned registration was missed.'
$fixture.labels[0].name = 'pulse-release'
Assert-Rejected { Get-ExactRegistration $name 42 } 'Build cleanup accepted a release registration.'
Assert-True ((Get-ExactRegistration $name 42 'pulse-release').id -eq 42) 'Dedicated draft registration was missed.'
$fixture.labels[0].name = 'pulse'
Assert-Rejected { Get-ExactRegistration $name 42 'pulse-release' } 'Draft cleanup accepted a build registration.'
$buildLabels = $fixture.labels
$fixture.labels = @([pscustomobject]@{name='Linux'}, [pscustomobject]@{name='pulse'}, [pscustomobject]@{name='pulse-release'})
Assert-Rejected { Get-ExactRegistration $name 42 } 'Build cleanup accepted a listener with both roles.'
Assert-Rejected { Get-ExactRegistration $name 42 'pulse-release' } 'Draft cleanup accepted a listener with both roles.'
$fixture.labels[2].name = 'PULSE-RELEASE'
Assert-Rejected { Get-ExactRegistration $name } 'Recovery accepted a second role with different capitalization.'
$fixture.labels = $buildLabels
$fixture.status = 'online'
Assert-Rejected { Get-ExactRegistration $name } 'Live runner accepted by name alone.'
$fixture.status = 'offline'
$fixture.busy = $true
Assert-Rejected { Get-ExactRegistration $name } 'Busy runner accepted by name alone.'
$fixture.busy = $false
Assert-Rejected { Get-ExactRegistration $name 43 } 'Changed runner ID was accepted.'
$fixture.name = 'other-runner'
Assert-True ($null -eq (Get-ExactRegistration $name)) 'Unrelated runner matched.'
$fixture.name = $name
$fixture.ephemeral = $false
Assert-Rejected { Get-ExactRegistration $name } 'Persistent runner matched.'
$fixture.ephemeral = 'false'
Assert-Rejected { Get-ExactRegistration $name 42 } 'Malformed ephemeral metadata matched.'
$fixture.ephemeral = $true
$fixtures = @($fixture,$fixture)
Assert-Rejected { Get-ExactRegistration $name } 'Ambiguous runner matched.'
$parserErrors = $null
foreach ($file in @('runner.ps1','common.ps1')) {
    $null = [Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot $file),[ref]$null,[ref]$parserErrors)
    Assert-True (!$parserErrors.Count) "PowerShell parse failed for $file."
}

# Simulate recovery after interrupted registration. All paths and API responses
# are controlled fixtures. No Docker daemon, process kill, or GitHub call is used.
$box = [IO.Directory]::CreateTempSubdirectory('sinus-runner-test-')
try {
    $SessionId = [guid]::NewGuid()
    $idText = $SessionId.ToString('N')
    $name = "sinus-rehearsal-$idText"
    function Get-RehearsalRoot([guid]$Id) { Join-Path $box.FullName 'SinusRunnerRehearsal' $Id.ToString('N') }
    function Stop-OwnedContainer($Name,$IdText) { Assert-True ($Name -ceq "sinus-rehearsal-$IdText") 'Unexpected container.' }
    $root = Get-RehearsalRoot $SessionId
    $null = [IO.Directory]::CreateDirectory((Join-Path $root 'payload'))
    [IO.File]::WriteAllText((Join-Path $root 'payload/.credentials'),'offline')
    [IO.File]::WriteAllText((Join-Path $root 'registration.requested'),'requested')
    $marker = Join-Path $root 'session.json'
    [IO.File]::WriteAllText($marker,(@{id=$idText;repository='other/repo';platform='LinuxDocker'}|ConvertTo-Json))
    Assert-Rejected { Get-StopPlan $SessionId } 'Stop preview trusted a forged session.'
    Assert-Rejected { Finish-Rehearsal } 'Forged session marker accepted.'
    Assert-True (Test-Path -LiteralPath (Join-Path $root 'payload/.credentials')) 'Foreign payload changed.'
    [IO.File]::WriteAllText($marker,(@{id=$idText;repository='CoreyRo/Sinus';platform='LinuxDocker'}|ConvertTo-Json))
    $preview = Get-StopPlan $SessionId
    Assert-True ($preview.hasState -and !$preview.execute -and $preview.registrationRequested -and $preview.platform -ceq 'LinuxDocker') 'Stop preview missed the owned Linux session.'
    Assert-True (!(Test-Path -LiteralPath (Join-Path $root 'controller.lock')) -and !(Test-Path -LiteralPath (Join-Path $root 'stop.request'))) 'Preview signalled or locked the controller.'
    $otherId = [guid]::NewGuid()
    $otherRoot = Get-RehearsalRoot $otherId
    $null = [IO.Directory]::CreateDirectory($otherRoot)
    $otherLock = [IO.File]::Open((Join-Path $otherRoot 'controller.lock'),'CreateNew','ReadWrite','None')
    $otherMarker = Join-Path $otherRoot 'session.json'
    [IO.File]::WriteAllText($otherMarker,(@{id=$otherId.ToString('N');repository='CoreyRo/Sinus';platform='Windows'}|ConvertTo-Json))
    $calls = [Collections.Generic.List[string]]::new()
    function Invoke-RunnerApi($Method,$Endpoint,$Body) {
        $calls.Add("$Method $Endpoint")
        if ($Endpoint -ceq 'repos/CoreyRo/Sinus') { return @{full_name='CoreyRo/Sinus';private=$true;archived=$false} }
        if ($Method -ceq 'GET') { return @{runners=@(
            @{id=322;name="sinus-rehearsal-$($otherId.ToString('N'))";status='online';busy=$true}
            @{id=321;name=$name;labels=@(@{name='pulse'});ephemeral=$true;status='offline';busy=$false}
        )} }
        if ($Method -cne 'DELETE' -or $Endpoint -cne 'repos/CoreyRo/Sinus/actions/runners/321') { throw 'Unexpected remote cleanup.' }
    }
    Finish-Rehearsal
    Assert-True ($calls.Count -eq 3 -and $calls[2] -ceq 'DELETE repos/CoreyRo/Sinus/actions/runners/321') 'Incorrect cleanup sequence.'
    Assert-True (!(Test-Path -LiteralPath (Join-Path $root 'payload'))) 'Fixture credentials survived cleanup.'
    Remove-FinishedSession
    Assert-True (!(Test-Path -LiteralPath $root)) 'Session directory survived teardown.'
    Assert-True (!(Get-StopPlan $SessionId).hasState) 'Repeated Stop still found state.'
    # Use stand-ins for both Windows listeners so a path match is the only
    # way to request a process stop. Never enumerate real host processes.
    $null = [IO.Directory]::CreateDirectory((Join-Path $root 'payload/bin'))
    [IO.File]::WriteAllText($marker,(@{id=$idText;repository='CoreyRo/Sinus';platform='Windows'}|ConvertTo-Json))
    $owned = [pscustomobject]@{Path=(Join-Path $root 'payload/bin/Runner.Listener.exe');stopped=$false}
    $foreign = [pscustomobject]@{Path=(Join-Path $otherRoot 'payload/bin/Runner.Listener.exe');stopped=$false}
    foreach ($mock in @($owned,$foreign)) {
        $mock | Add-Member ScriptMethod Kill { $this.stopped=$true }
        $mock | Add-Member ScriptMethod WaitForExit { return $this.stopped }
    }
    function Get-Process($Name,$ErrorAction) {
        Assert-True ($Name -ceq 'Runner.Listener') 'Unexpected listener lookup.'
        return @($foreign,$owned)
    }
    Finish-Rehearsal
    Assert-True ($owned.stopped -and !$foreign.stopped) 'Windows recovery targeted the wrong listener.'
    Assert-True ($calls.Count -eq 3) 'Unregistered Windows recovery contacted the API.'
    Remove-FinishedSession
    Assert-True ((Test-Path -LiteralPath $otherMarker) -and !(Test-Path -LiteralPath (Join-Path $otherRoot 'stop.request'))) 'Another controller was altered.'
} finally {
    if ($otherLock) { $otherLock.Dispose() }
    $checked = [IO.Path]::GetFullPath($box.FullName)
    $parent = [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetFullPath([IO.Path]::GetTempPath()))
    if ([IO.Path]::GetDirectoryName($checked) -cne $parent -or !([IO.Path]::GetFileName($checked).StartsWith('sinus-runner-test-'))) { throw 'Unexpected fixture path.' }
    Remove-Item -LiteralPath $checked -Force -Recurse
}
'Passed offline runner checks.'
