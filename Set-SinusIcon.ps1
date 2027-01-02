using namespace System.Windows.Media
using namespace System.Windows.Media.Imaging
param([string]$Exe = "$PSScriptRoot/Sinus.exe", [switch]$AssetsOnly)
$ErrorActionPreference = 'Stop'
$iconPath = "$PSScriptRoot/assets/Sinus.ico"
if ($AssetsOnly) {
    Add-Type -AssemblyName PresentationCore,WindowsBase
    [xml]$orbit = Get-Content -LiteralPath "$PSScriptRoot/assets/Orbit.svg" -Raw
    $path = $orbit.svg.path
    $geometry = [Geometry]::Parse($path.d)
    $pen = [Pen]::new([BrushConverter]::new().ConvertFromString($orbit.svg.color), [double]$path.'stroke-width')
    $pen.StartLineCap = $pen.EndLineCap = $pen.LineJoin = 'Round'
    $sizes = 16,20,24,28,32,36,40,48,64,72,80,96,128,256
    $frames = foreach ($size in $sizes) {
        $drawing = [DrawingVisual]::new()
        $context = $drawing.RenderOpen()
        $context.PushTransform([ScaleTransform]::new($size/128.0,$size/128.0))
        $context.DrawGeometry($null,$pen,$geometry)
        $context.Pop()
        $context.Close()
        $bitmap = [RenderTargetBitmap]::new($size,$size,96,96,[PixelFormats]::Pbgra32)
        $bitmap.Render($drawing)
        $encoder = [PngBitmapEncoder]::new()
        $encoder.Frames.Add([BitmapFrame]::Create($bitmap))
        $stream = [IO.MemoryStream]::new()
        $encoder.Save($stream)
        [pscustomobject]@{ Size = $size; Data = $stream.ToArray() }
        $stream.Dispose()
    }
    $ico = [IO.BinaryWriter]::new([IO.MemoryStream]::new())
    try {
        $ico.Write([uint16]0)
        $ico.Write([uint16]1)
        $ico.Write([uint16]$frames.Count)
        $offset = 6 + 16 * $frames.Count
        foreach ($frame in $frames) {
            $ico.Write([byte]($frame.Size % 256))
            $ico.Write([byte]($frame.Size % 256))
            $ico.Write([uint16]0)
            $ico.Write([uint16]1)
            $ico.Write([uint16]32)
            $ico.Write([uint32]$frame.Data.Length)
            $ico.Write([uint32]$offset)
            $offset += $frame.Data.Length
        }
        foreach ($frame in $frames) { $ico.Write([byte[]]$frame.Data) }
        [IO.File]::WriteAllBytes($iconPath, $ico.BaseStream.ToArray())
    } finally { $ico.Dispose() }
    return
}

# Embed the shipped ICO verbatim. Rasterizing Orbit.svg during a build can
# produce different PNG bytes on different versions of Windows.
$icon = [IO.File]::ReadAllBytes($iconPath)
if ($icon.Length -lt 6 -or [BitConverter]::ToUInt32($icon,0) -ne 65536) { throw 'Invalid ICO header.' }
$count = [BitConverter]::ToUInt16($icon,4)
$directoryEnd = 6 + 16 * $count
if (!$count -or $directoryEnd -gt $icon.Length) { throw 'Invalid ICO directory.' }
$group = [IO.BinaryWriter]::new([IO.MemoryStream]::new())
try {
    $group.Write($icon,0,6)
    $frames = @(for ($i=0; $i -lt $count; $i++) {
        $entry = 6 + 16 * $i
        $length = [BitConverter]::ToUInt32($icon,$entry + 8)
        $start = [BitConverter]::ToUInt32($icon,$entry + 12)
        if (!$length -or $start -lt $directoryEnd -or $start -gt $icon.Length - $length) {
            throw "Invalid ICO frame $i."
        }
        # A group resource replaces the byte offset with a 16-bit image ID.
        $group.Write($icon,$entry,12)
        $group.Write([uint16]($i+1))
        $data = [byte[]]::new($length)
        [Array]::Copy($icon,$start,$data,0,$length)
        [pscustomobject]@{ Data = $data }
    })
    $groupData = $group.BaseStream.ToArray()
} finally { $group.Dispose() }

if (-not ('SinusIconResource' -as [type])) {
    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class SinusIconResource {
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern IntPtr BeginUpdateResource(string file, bool deleteExisting);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern bool UpdateResource(IntPtr handle, IntPtr kind, IntPtr name, ushort lang, byte[] bytes, int size);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern bool EndUpdateResource(IntPtr handle, bool discard);
}
"@
}
$handle = [SinusIconResource]::BeginUpdateResource((Resolve-Path -LiteralPath $Exe).Path,$false)
if (!$handle) { throw [ComponentModel.Win32Exception]::new() }
$discard = $true
try {
    for ($i=0; $i -lt $frames.Count; $i++) {
        $bytes = $frames[$i].Data
        if (![SinusIconResource]::UpdateResource($handle,3,($i+1),0,$bytes,$bytes.Length)) {
            throw [ComponentModel.Win32Exception]::new()
        }
    }
    if (![SinusIconResource]::UpdateResource($handle,14,1,0,$groupData,$groupData.Length)) {
        throw [ComponentModel.Win32Exception]::new()
    }
    $discard = $false
} finally {
    if (![SinusIconResource]::EndUpdateResource($handle,$discard)) { throw [ComponentModel.Win32Exception]::new() }
}
