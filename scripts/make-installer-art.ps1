Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$iconPath = Join-Path $root 'assets\icon-256.png'
$outDir = Join-Path $root 'rust-native\installer'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-Canvas {
    param([int]$Width, [int]$Height, [string]$Top, [string]$Bottom)
    $bmp = New-Object System.Drawing.Bitmap($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $rect = New-Object System.Drawing.Rectangle(0, 0, $Width, $Height)
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $rect,
        [System.Drawing.ColorTranslator]::FromHtml($Top),
        [System.Drawing.ColorTranslator]::FromHtml($Bottom),
        90.0
    )
    $g.FillRectangle($brush, $rect)
    $brush.Dispose()
    return @{ Bitmap = $bmp; Graphics = $g }
}

function Add-ArusIcon {
    param($Graphics, [string]$Path, [int]$X, [int]$Y, [int]$Size)
    $image = [System.Drawing.Image]::FromFile($Path)
    $Graphics.DrawImage($image, $X, $Y, $Size, $Size)
    $image.Dispose()
}

function Add-Text {
    param($Graphics, [string]$Text, [string]$FontName, [float]$Size, [string]$Color, [float]$X, [float]$Y, [float]$Width = 0, [string]$Align = 'Near', [System.Drawing.FontStyle]$Style = [System.Drawing.FontStyle]::Regular)
    $font = New-Object System.Drawing.Font($FontName, $Size, $Style, [System.Drawing.GraphicsUnit]::Pixel)
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($Color))
    if ($Width -gt 0) {
        $rect = New-Object System.Drawing.RectangleF($X, $Y, $Width, 200)
        $format = New-Object System.Drawing.StringFormat
        $format.Alignment = [System.Drawing.StringAlignment]::$Align
        $Graphics.DrawString($Text, $font, $brush, $rect, $format)
        $format.Dispose()
    } else {
        $Graphics.DrawString($Text, $font, $brush, $X, $Y)
    }
    $brush.Dispose()
    $font.Dispose()
}

# Header: 150 x 57 — appears on installer pages.
$header = New-Canvas -Width 150 -Height 57 -Top '#05070A' -Bottom '#0B1830'
$g = $header.Graphics
Add-ArusIcon -Graphics $g -Path $iconPath -X 9 -Y 11 -Size 36
Add-Text -Graphics $g -Text 'Arus' -FontName 'Segoe UI' -Size 17 -Color '#F4F7FA' -X 52 -Y 9 -Style ([System.Drawing.FontStyle]::Bold)
Add-Text -Graphics $g -Text 'Download manager' -FontName 'Segoe UI' -Size 8 -Color '#8FA3BF' -X 53 -Y 31
$accent = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#0A84FF'))
$g.FillRectangle($accent, 0, 55, 150, 2)
$accent.Dispose()
$g.Dispose()
$header.Bitmap.Save((Join-Path $outDir 'header.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
$header.Bitmap.Dispose()

# Sidebar: 164 x 314 — appears on Welcome and Finish pages.
$sidebar = New-Canvas -Width 164 -Height 314 -Top '#05070A' -Bottom '#0A1526'
$g = $sidebar.Graphics
$glow = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#0B1B31'))
$g.FillEllipse($glow, -70, 220, 260, 260)
$glow.Dispose()
$edge = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#12243D'), 1)
$g.DrawLine($edge, 163, 0, 163, 314)
$edge.Dispose()
Add-ArusIcon -Graphics $g -Path $iconPath -X 43 -Y 52 -Size 78
Add-Text -Graphics $g -Text 'Arus' -FontName 'Segoe UI' -Size 30 -Color '#F4F7FA' -X 0 -Y 150 -Width 164 -Align 'Center' -Style ([System.Drawing.FontStyle]::Bold)
Add-Text -Graphics $g -Text 'Download manager' -FontName 'Segoe UI' -Size 9 -Color '#8FA3BF' -X 0 -Y 192 -Width 164 -Align 'Center'
$line = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#0A84FF'), 2)
$g.DrawLine($line, 62, 218, 102, 218)
$line.Dispose()
Add-Text -Graphics $g -Text 'Rust + WebView2' -FontName 'Segoe UI' -Size 8 -Color '#5E718A' -X 0 -Y 238 -Width 164 -Align 'Center'
Add-Text -Graphics $g -Text 'Windows 10/11 - 64-bit' -FontName 'Segoe UI' -Size 8 -Color '#5E718A' -X 0 -Y 254 -Width 164 -Align 'Center'
Add-Text -Graphics $g -Text 'Gratis - Tanpa iklan' -FontName 'Segoe UI' -Size 8 -Color '#5E718A' -X 0 -Y 274 -Width 164 -Align 'Center'
$g.Dispose()
$sidebar.Bitmap.Save((Join-Path $outDir 'sidebar.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
$sidebar.Bitmap.Dispose()

Write-Output "Installer art written to $outDir"
