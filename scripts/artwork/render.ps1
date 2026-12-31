# Regenerate the Inno Setup bitmaps on Windows with pwsh -STA -File render.ps1.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore, PresentationFramework
$assets = Join-Path $PSScriptRoot '../../assets'
[xml]$orbit = Get-Content -Raw (Join-Path $assets Orbit.svg)
[xml]$sinus = Get-Content -Raw (Join-Path $assets Sinus.svg)
[xml]$serum = Get-Content -Raw (Join-Path $assets Serum.svg)

function Draw-Wordmark($source, $x, $y, $scale, $brush) {
    # The bundled SVGs outline Montserrat SemiBold as individual letters.
    $dc.PushTransform([Windows.Media.TranslateTransform]::new($x, $y))
    $dc.PushTransform([Windows.Media.ScaleTransform]::new($scale, $scale))
    foreach ($letter in $source.svg.path) {
        if ($letter.transform -match '^translate\(([\d.]+) \d+\)(?: scale\(([\d.]+)\))?$') {
            # SVG letter coordinates are relative to the baseline of the word.
            $dc.PushTransform([Windows.Media.TranslateTransform]::new($Matches[1], 0))
            if ($Matches[2]) {
                $dc.PushTransform([Windows.Media.ScaleTransform]::new($Matches[2], $Matches[2]))
            }
            $dc.DrawGeometry($brush, $null, [Windows.Media.Geometry]::Parse("F1 $($letter.d)"))
            if ($Matches[2]) { $dc.Pop() }
            $dc.Pop()
        }
    }
    $dc.Pop()
    $dc.Pop()
}

function Draw-Orbit($x, $y, $size, $brush) {
    $pen = [Windows.Media.Pen]::new($brush, $orbit.svg.path.'stroke-width')
    $pen.StartLineCap = 'Round'
    $pen.EndLineCap = 'Round'
    $pen.LineJoin = 'Round'
    $dc.PushTransform([Windows.Media.TranslateTransform]::new($x, $y))
    $dc.PushTransform([Windows.Media.ScaleTransform]::new($size / 128, $size / 128))
    $dc.DrawGeometry($null, $pen, [Windows.Media.Geometry]::Parse($orbit.svg.path.d))
    $dc.Pop()
    $dc.Pop()
}

function Draw-Panel {
    $halo = [Windows.Media.RadialGradientBrush]::new('#442128', '#14151A')
    $halo.Center = $halo.GradientOrigin = '0.5,0.29'
    $halo.RadiusX = 0.85
    $halo.RadiusY = 0.51
    $dc.DrawRectangle($halo, $null, [Windows.Rect]::new(0, 0, 164, 314))
    foreach ($radius in 58, 69, 81) {
        $dc.DrawEllipse($null, [Windows.Media.Pen]::new('#22FF7465', 0.6), [Windows.Point]::new(82, 91), $radius, $radius)
    }
    $coral = [Windows.Media.LinearGradientBrush]::new([Windows.Media.Color]'#FF8067', [Windows.Media.Color]'#FF443F', 90.0)
    Draw-Orbit 30 39 104 $coral
    Draw-Wordmark $sinus -47 208 0.5 '#FFFAF7'

    $trace = [Windows.Media.Geometry]::Parse('M0 240 H62 L69 247 77 226 86 254 93 235 98 240 H164')
    $dc.DrawGeometry($null, [Windows.Media.Pen]::new('#FA6956', 1.4), $trace)
    Draw-Wordmark $serum 7 292 0.20 '#F6EBE9'
    $dc.DrawText([Windows.Media.FormattedText]::new('IDE', [cultureinfo]::InvariantCulture,
        [Windows.FlowDirection]::LeftToRight, [Windows.Media.Typeface]::new('Segoe UI Semibold'),
        11, '#FF8976', 4), [Windows.Point]::new(104, 280))
}

foreach ($small in $false, $true) {
    $visual = [Windows.Media.DrawingVisual]::new()
    $dc = $visual.RenderOpen()
    if ($small) {
        $name = 'wizard-small'
        $width = $height = 55
        $dc.DrawRectangle([Windows.Media.Brushes]::White, $null, [Windows.Rect]::new(0, 0, 55, 55))
        Draw-Orbit 1 1 53 $orbit.svg.color
    } else {
        $name = 'wizard'
        $width = 164
        $height = 314
        Draw-Panel
    }
    $dc.Close()
    foreach ($scale in 1, 2, 3) {
        $suffix = if ($scale -gt 1) { "@${scale}x" } else { '' }
        $file = Join-Path $PSScriptRoot "$name$suffix.bmp"
        $dpi = 96 * $scale
        $image = [Windows.Media.Imaging.RenderTargetBitmap]::new($width * $scale, $height * $scale,
            $dpi, $dpi, [Windows.Media.PixelFormats]::Pbgra32)
        $image.Render($visual)
        $pixels = [Windows.Media.Imaging.FormatConvertedBitmap]::new($image, [Windows.Media.PixelFormats]::Bgr24, $null, 0)
        $encoder = [Windows.Media.Imaging.BmpBitmapEncoder]::new()
        $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($pixels))
        $stream = [IO.File]::Create($file)
        try { $encoder.Save($stream) } finally { $stream.Dispose() }
    }
}
