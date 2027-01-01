#requires -Version 7.0
[CmdletBinding()]
param([string]$SerumRoot)

$ErrorActionPreference = 'Stop'
$pin = Get-Content -LiteralPath "$PSScriptRoot/serum-core.lock.json" -Raw | ConvertFrom-Json -AsHashtable
$vendor = Join-Path $PSScriptRoot '../vendor/serum'
$utf8 = [Text.UTF8Encoding]::new($false, $true)

function Confirm-Inventory([string]$Directory, [string[]]$Names, [string]$Prefix = '') {
    $found = @(Get-ChildItem -LiteralPath $Directory -Force)
    foreach ($item in $found) {
        $relative = $Prefix + $item.Name
        if ($item.PSIsContainer -and !$item.LinkType -and ($Names | Where-Object { $_.StartsWith("$relative/", [StringComparison]::Ordinal) })) {
            Confirm-Inventory $item.FullName $Names "$relative/"
        } elseif ($item.PSIsContainer -or $item.LinkType -or $relative -cnotin $Names) {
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
    # The vendored snapshot stays flat. Accept the original release or its feature folders.
    $upstream = @{}
    $flat = Test-Path -LiteralPath "$SerumRoot/core/document.blood" -PathType Leaf
    foreach ($name in $names) {
        if ($name -ceq 'LICENSE') { continue }
        $upstream[$name] = if ($flat -or $name -ceq 'package.blood') { $name }
                           elseif ($name -cmatch '^document[_.]') { "document/$name" }
                           elseif ($name -cmatch '^merge[_.]') { "merge/$name" }
                           elseif ($name -cmatch '^(project|explorer)[_.]') { "project/$name" }
                           else { throw "Unknown Serum feature for $name" }
    }
    $inventory = @($upstream.Values)
    if (!$flat) {
        # Recognize Serum's editor-only modules without copying them into the pinned package.
        $inventory += 'language/index.blood', 'language/index_tests.blood',
                      'language/diagnostics.blood', 'language/diagnostics_tests.blood'
    }
    Confirm-Inventory "$SerumRoot/core" $inventory
}
if (Test-Path -LiteralPath $vendor) { Confirm-Inventory $vendor $names }

$contents = @{}
foreach ($name in $names) {
    $file = if (!$SerumRoot) { Join-Path $vendor $name }
            elseif ($name -ceq 'LICENSE') { Join-Path $SerumRoot $name }
            else { Join-Path "$SerumRoot/core" $upstream[$name] }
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
