#Requires -Version 7.4
<#
.SYNOPSIS
Checks Sinus input handling with headless Blood scenes and local dispatch fixtures.
.EXAMPLE
pwsh -NoProfile -File ./scripts/test-input.ps1
.EXAMPLE
pwsh -NoProfile -File ./scripts/test-input.ps1 -List
Discovers the same cases in the pinned host overlay without executing tests.
See vendor/blood-host/README.md for offline source and compiler setup.
#>
[CmdletBinding()]
param([switch] $List)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$cases = @(
    # Composer rules, including invalid mentions, blank and pending sends.
    'composer controls use the same trimmed prompt and mention rules as dispatch'
    'an unknown mention preserves the draft and blocks sending to All agents'
    'composer controls block mouse and Enter for blank drafts and enable them after typing'
    'composer controls native mouse Enter and accessible activation obey the same gate in all chats'
    'composer controls native repeated send queues just one turn per room'
    # Profile bindings, modifier keys and dispatch scope.
    'profile shortcuts preserve old defaults and reject collisions or reserved editor keys'
    'profile shortcuts repair malformed settings before dispatch and display'
    'profile shortcuts dispatch only the chosen keys in the main window'
    'profile shortcuts use host Control and leave the system key alone'
    # Typing, Tab, paste, selection, composition and line endings.
    'split editor accepts typed text directly in either file'
    'editor autosave arms a first Tab on its focused line and protects unconsented and recovered drafts'
    'embedded Serum applies a reversed UTF-8 selection and places the caret after pasted text'
    'syntax active row mounts exactly one native field through Find and IME composition'
    'editor preserves blank lines and trailing CRLF through split join and paste'
) | ForEach-Object { "pulse.$_" }

$arguments = @('test', '--json', '--exact')
if ($List) { $arguments += '--list' }
foreach ($case in $cases) { $arguments += '-k', $case }

$output = & node (Join-Path $root 'vendor/blood-host/build.cjs') @arguments
if ($LASTEXITCODE) {
    $output | Write-Output
    throw "The input checks failed with exit code $LASTEXITCODE."
}
$result = ($output -join [Environment]::NewLine) | ConvertFrom-Json
if (!$result.ok -or $result.picked -ne $cases.Count -or $result.refused -or $result.skipped -or $result.omitted) {
    throw "Expected $($cases.Count) input cases. Blood picked $($result.picked), refused $($result.refused), skipped $($result.skipped) and omitted $($result.omitted)."
}
if ($List) {
    if ($result.executed -ne 0 -or (Compare-Object $cases @($result.choices.name) -CaseSensitive)) {
        throw 'Blood discovery differs from the input case list.'
    }
    $result.choices | Select-Object path, name
} else {
    if ($result.passed -ne $cases.Count) { throw "Only $($result.passed) input cases passed." }
    Write-Output "$($result.passed) input cases passed ($($result.executed) executed, $($result.cached) cached)."
}
