#requires -Version 7.0
$ErrorActionPreference = 'Stop'
$root = [IO.Directory]::CreateTempSubdirectory('sinus-sync-').FullName
try {
    $scripts = New-Item -ItemType Directory -Path "$root/scripts"
    Copy-Item "$PSScriptRoot/../sync-serum-core.ps1", "$PSScriptRoot/../serum-core.lock.json" -Destination $scripts
    $vendor = "$PSScriptRoot/../../vendor/serum"
    Copy-Item "$vendor/LICENSE" -Destination $root
    foreach ($folder in 'document', 'merge', 'project', 'language') {
        [void](New-Item -ItemType Directory -Path "$root/core/$folder" -Force)
    }
    foreach ($file in Get-ChildItem "$vendor/*.blood") {
        $folder = switch -Regex ($file.Name) {
            '^document' { 'document' }
            '^merge' { 'merge' }
            '^package' { '.' }
            default { 'project' }
        }
        Copy-Item -LiteralPath $file.FullName -Destination "$root/core/$folder"
    }
    foreach ($name in 'index', 'index_tests', 'diagnostics', 'diagnostics_tests') {
        Set-Content -LiteralPath "$root/core/language/$name.blood" -Value 'editor only'
    }
    & "$scripts/sync-serum-core.ps1" -SerumRoot $root
    & "$scripts/sync-serum-core.ps1"
    Set-Content -LiteralPath "$root/core/language/unknown.blood" -Value 'unexpected'
    try {
        & "$scripts/sync-serum-core.ps1" -SerumRoot $root
        throw 'Unexpected language file passed inventory validation'
    } catch {
        if ($_.Exception.Message -notlike 'Unexpected entry in the pinned Serum package:*unknown.blood') { throw }
    }
} finally {
    if ((Resolve-Path -LiteralPath $root).Path -eq $root -and (Split-Path $root -Leaf) -like 'sinus-sync-*') {
        Remove-Item -LiteralPath $root -Recurse -Force
    }
}
