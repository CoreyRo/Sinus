#requires -Version 7.0
[CmdletBinding()]
param([string]$SerumRoot)

$ErrorActionPreference = 'Stop'
$pin = Get-Content -LiteralPath "$PSScriptRoot/serum-core.lock.json" -Raw | ConvertFrom-Json -AsHashtable
$vendor = Join-Path $PSScriptRoot '../vendor/serum'
$utf8 = [Text.UTF8Encoding]::new($false, $true)

function Confirm-Inventory([string]$Directory, [string[]]$Names) {
    $found = @(Get-ChildItem -LiteralPath $Directory -Force)
    foreach ($item in $found) {
        if ($item.PSIsContainer -or $item.LinkType -or $item.Name -cnotin $Names) {
            throw "Unexpected entry in the pinned Serum package: $($item.FullName)"
        }
    }
}

$names = @($pin.files.Keys)
foreach ($name in $names) {
    if ($name -cne 'LICENSE' -and $name -cnotmatch '^[a-z][a-z0-9_]*\.blood$') {
        throw "Invalid pinned filename: $name"
    }
}
if ($SerumRoot) {
    $SerumRoot = (Resolve-Path -LiteralPath $SerumRoot).Path
    Confirm-Inventory "$SerumRoot/core" @($names | Where-Object { $_ -cne 'LICENSE' })
}
if (Test-Path -LiteralPath $vendor) { Confirm-Inventory $vendor $names }

$contents = @{}
foreach ($name in $names) {
    $file = if (!$SerumRoot) { Join-Path $vendor $name }
            elseif ($name -ceq 'LICENSE') { Join-Path $SerumRoot $name }
            else { Join-Path "$SerumRoot/core" $name }
    $body = [IO.File]::ReadAllText($file, $utf8).Replace("`r`n", "`n")
    $digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($utf8.GetBytes($body)))
    if ($digest -ne $pin.files[$name]) { throw "Serum content differs from the pin: $file" }
    $contents[$name] = $body
}
if ($SerumRoot) {
    [void][IO.Directory]::CreateDirectory($vendor)
    foreach ($name in $names) { [IO.File]::WriteAllText((Join-Path $vendor $name), $contents[$name], $utf8) }
}
Write-Output "Verified $($names.Count) pinned Serum files."
