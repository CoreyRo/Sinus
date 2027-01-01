#Requires -Version 7.4
param(
    [Parameter(Mandatory)][string] $Archive,
    [Parameter(Mandatory)][string] $Prefix,
    [Parameter(Mandatory)][string] $SourceRoot
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$stage = New-TemporaryFile
$root = "$($stage.FullName).dir"
try {
    node "$SourceRoot/vendor/blood-host/build.cjs" copy-scoped-source $root
    $zip = [IO.Compression.ZipFile]::Open($Archive, 'Update')
    try {
        foreach ($file in Get-ChildItem -LiteralPath $root -Recurse -Force -File) {
            $relative = [IO.Path]::GetRelativePath($root, $file.FullName).Replace('\', '/')
            $name = $Prefix + 'vendor/upstream/scopedfs/' + $relative
            if ($zip.GetEntry($name)) { throw "Duplicate scopedfs source entry $name" }
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $name)
        }
    } finally { $zip.Dispose() }
} finally {
    if (Test-Path -LiteralPath $root -PathType Container) {
        if ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($root)) -ne $stage.DirectoryName) { throw 'Unexpected staging directory' }
        Remove-Item -LiteralPath $root -Recurse -Force
    }
    Remove-Item -LiteralPath $stage.FullName -Force
}
