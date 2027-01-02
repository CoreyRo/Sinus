# Run in a Visual Studio developer shell or with the C++ build tools installed.
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $editbin = (Get-Command editbin.exe -ErrorAction SilentlyContinue).Source
    if (!$editbin) {
        $vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
        $editbin = & $vswhere -latest -products '*' -find 'VC\Tools\MSVC\*\bin\Hostx64\x64\editbin.exe' |
            Sort-Object -Descending | Select-Object -First 1
    }
    if (!$editbin) { throw 'Install the Visual Studio C++ build tools.' }
    $output = Join-Path $PSScriptRoot 'Sinus.build.exe'
    node "$PSScriptRoot/vendor/blood-host/build.cjs" build -o $output
    if ($LASTEXITCODE) { throw 'Blood compilation failed.' }
    & $editbin /NOLOGO /SUBSYSTEM:WINDOWS $output
    if ($LASTEXITCODE) { throw 'Could not set the Windows subsystem.' }
    & "$PSScriptRoot/Set-SinusIcon.ps1" -Exe $output
    node "$PSScriptRoot/scripts/build-webview.cjs"
    if ($LASTEXITCODE) { throw 'Webview helper compilation failed.' }
    # Keep the standalone stdio server in the console subsystem.
    node "$PSScriptRoot/vendor/blood-host/build.cjs" build harness_cli.main -o "$PSScriptRoot/sinus-harness.exe"
    if ($LASTEXITCODE) { throw 'Harness runtime compilation failed.' }
    [IO.File]::Copy($output, (Join-Path $PSScriptRoot 'Sinus.exe'), $true)
    Remove-Item -LiteralPath $output
    Write-Output 'Built Sinus.exe with Orbit icons.'
} finally {
    Pop-Location
}
