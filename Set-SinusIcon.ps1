using namespace System.Windows.Media
using namespace System.Windows.Media.Imaging
param([string]$Exe = "$PSScriptRoot/Sinus.exe", [switch]$AssetsOnly)
$ErrorActionPreference = 'Stop'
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

# Windows uses a resource ID in place of each ICO image offset.
$ico = [IO.BinaryWriter]::new([IO.MemoryStream]::new())
$group = [IO.BinaryWriter]::new([IO.MemoryStream]::new())
foreach ($writer in $ico,$group) {
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]$frames.Count)
}
$offset = 6 + 16 * $frames.Count
for ($i=0; $i -lt $frames.Count; $i++) {
    $frame = $frames[$i]
    foreach ($writer in $ico,$group) {
        $writer.Write([byte]($frame.Size % 256))
        $writer.Write([byte]($frame.Size % 256))
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]32)
        $writer.Write([uint32]$frame.Data.Length)
    }
    $ico.Write([uint32]$offset)
    $group.Write([uint16]($i+1))
    $offset += $frame.Data.Length
}
foreach ($frame in $frames) { $ico.Write([byte[]]$frame.Data) }
$groupData = $group.BaseStream.ToArray()
[IO.File]::WriteAllBytes("$PSScriptRoot/assets/Sinus.ico",$ico.BaseStream.ToArray())
$ico.Dispose()
$group.Dispose()
if ($AssetsOnly) { return }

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
