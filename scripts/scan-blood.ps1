#Requires -Version 7.3
[CmdletBinding()]
param([string] $Project = (Get-Location).Path)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$referenceDigest = '30a422b40ccaaeb5af7d6c415e42704ac8c62bb350927c0e97a65b47090917e8'
$scanner = $null
$status = 2
$stage = $null
try {
    if (!$IsWindows) { throw 'Run scripts/scan-blood.sh on Linux.' }
    $projectDir = (Get-Item -LiteralPath $Project).FullName
    if (!(Test-Path -LiteralPath (Join-Path $projectDir 'package.blood') -PathType Leaf) -and
        !(Test-Path -LiteralPath (Join-Path $projectDir 'workspace.blood') -PathType Leaf)) {
        throw 'Blood project manifest is missing.'
    }
    $stage = [IO.Directory]::CreateTempSubdirectory('sinus-blood-scan-').FullName
    $source = if ($null -ne $env:BLOOD_SCANNER_WINDOWS_BIN) {
        if (!$env:BLOOD_SCANNER_WINDOWS_BIN -or ![IO.Path]::IsPathFullyQualified($env:BLOOD_SCANNER_WINDOWS_BIN)) {
            throw 'Configured scanner path must be absolute.'
        }
        $env:BLOOD_SCANNER_WINDOWS_BIN
    } else {
        (Get-Command blood-scanner.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    }
    $digest = if ($null -eq $env:BLOOD_SCANNER_WINDOWS_SHA256) { $referenceDigest } else { $env:BLOOD_SCANNER_WINDOWS_SHA256 }
    if ($digest -notmatch '^[0-9a-fA-F]{64}$') { throw 'Invalid native scanner digest.' }
    $scanner = Join-Path $stage 'blood-scanner.exe'
    [IO.File]::Copy($source, $scanner)
    if ((Get-FileHash -LiteralPath $scanner -Algorithm SHA256).Hash -ne $digest) {
        throw 'Configured native scanner checksum mismatch.'
    }
    $start = [Diagnostics.ProcessStartInfo]::new()
    $start.FileName = $scanner
    $start.WorkingDirectory = $stage
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    foreach ($argument in @('scan', $projectDir, '--profile', 'default', '--min-score', '90', '--fail-on-severity', 'high', '--format', 'json')) {
        $start.ArgumentList.Add($argument)
    }
    $start.Environment.Clear()
    $start.Environment['SystemRoot'] = $env:SystemRoot
    $start.Environment['TEMP'] = $stage
    $start.Environment['TMP'] = $stage
    $process = [Diagnostics.Process]::Start($start)
    try {
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.BaseStream.CopyToAsync([IO.Stream]::Null)
        if (!$process.WaitForExit(600000)) {
            $process.Kill($true)
            $process.WaitForExit()
            throw 'Scanner timed out.'
        }
        [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout, $stderr))
        $status = $process.ExitCode
        if ($status -eq 0) {
            $report = $stdout.Result | ConvertFrom-Json -ErrorAction Stop
            if ($report.schemaVersion -cne 'blood-scan-result.v2' -or $report.tool.name -cne 'blood-scanner' -or
                $report.tool.version -cne '0.19.0' -or $report.coverage.complete -isnot [bool] -or
                $null -eq $report.severityCounts.high -or $null -eq $report.severityCounts.critical) {
                throw 'Unexpected native scanner report.'
            }
            if (!$report.coverage.complete -or @($report.coverage.gaps | Where-Object required).Count) { $status = 3 }
            elseif ($report.severityCounts.high -ne 0 -or $report.severityCounts.critical -ne 0) { $status = 1 }
        }
    } finally { $process.Dispose() }
} catch {
    # Provisioning errors can contain private paths. Keep CI output to the gate status.
    $status = 2
} finally {
    if ($stage) {
        if ($scanner) { [IO.File]::Delete($scanner) }
        [IO.Directory]::Delete($stage)
    }
}
switch ($status) {
    0 { Write-Output 'Blood Scanner 0.19.0: score at least 90, complete, no high or critical findings.' }
    1 { [Console]::Error.WriteLine('Blood Scanner 0.19.0: gate blocked. Review findings locally.') }
    3 { [Console]::Error.WriteLine('Blood Scanner 0.19.0: required coverage is incomplete.') }
    default { [Console]::Error.WriteLine("Blood Scanner 0.19.0: scanner or provisioning failed (exit $status).") }
}
exit $status
