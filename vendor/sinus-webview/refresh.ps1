# Re-extract only reviewed, regular Blood source blobs from a local Cyclops Git
# fork. We never check out another ref, execute its code or access a remote.
param([string]$Commit = "5fd187e9ff23af1f69880e17a15e465b0f3c7d44")
$ErrorActionPreference = 'Stop'
if ($Commit -cnotmatch '^[0-9a-f]{40}$') { throw 'Use a full reviewed Git commit ID.' }
function Source([string]$Path) {
    $process = [Diagnostics.ProcessStartInfo]::new('git')
    $process.UseShellExecute = $false
    $process.WorkingDirectory = Split-Path $PSScriptRoot -Parent
    $process.RedirectStandardOutput = $true
    $process.StandardOutputEncoding = [Text.UTF8Encoding]::new($false,$true)
    foreach ($item in @('--no-pager','--no-replace-objects','cat-file','blob',"${Commit}:$Path")) {
        $process.ArgumentList.Add($item)
    }
    $git = [Diagnostics.Process]::Start($process)
    try {
        $result = $git.StandardOutput.ReadToEnd()
        $git.WaitForExit()
        if ($git.ExitCode -ne 0) { throw "Could not read pinned blob $Path." }
        $result
    } finally { $git.Dispose() }
}

function Cut([string]$text,[string]$marker) {
    $place = $text.IndexOf($marker,[StringComparison]::Ordinal)
    if ($place -lt 0) { throw "Review the upstream format at $marker." }
    $place
}

$license = Source LICENSE
if ($license -cne [IO.File]::ReadAllText("$PSScriptRoot/LICENSE")) { throw 'The pinned MIT notice changed. Review the license before updating.' }
$dom = Source src/dom/dom.blood
$attr = @($dom.Split("`n") | Where-Object { $_.StartsWith('pub struct Attr ') })
if ($attr.Count -ne 1) { throw 'Expected one Attr declaration.' }
$tags = Source src/html/tags.blood
$tags = $tags.Substring(0,(Cut $tags '/// Elements that the standard calls special:')).TrimEnd()
$tokens = Source src/html/tokens.blood
$local = [IO.File]::ReadAllText("$PSScriptRoot/src/tokens.blood")
$aliases = $local.Substring((Cut $local '// Sinus only decodes the five predefined XML names.'))
$aliases = $aliases.Substring(0,(Cut $aliases 'fn number_entity('))
$tokens = $tokens.Substring(0,(Cut $tokens '/// The characters a name stands for')) + $aliases + $tokens.Substring((Cut $tokens 'fn number_entity('))
$tokens = $tokens.Replace('    let seen: Set<str> = Set.new()'+"`n",'')
$tokens = $tokens.Replace('push_attr(mut token.attrs, mut seen, move key, move value)','token.attrs.push(cyclops.dom.Attr { name: move key, value: move value })')
$tokens = $tokens.Substring(0,(Cut $tokens '/// The first attribute of a name counts.')) + "// Preserve all attribute occurrences for rejection of ambiguous controls.`n" + $tokens.Substring((Cut $tokens 'fn attr_text('))
$utf8 = [Text.UTF8Encoding]::new($false)
[IO.File]::WriteAllText("$PSScriptRoot/src/attr.blood","namespace cyclops.dom`n`n$($attr[0])`n",$utf8)
[IO.File]::WriteAllText("$PSScriptRoot/src/tags.blood","$tags`n",$utf8)
[IO.File]::WriteAllText("$PSScriptRoot/src/tokens.blood",$tokens.TrimEnd()+"`n",$utf8)
