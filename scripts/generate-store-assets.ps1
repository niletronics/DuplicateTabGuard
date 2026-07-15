param(
  [string]$OutputDirectory = (Join-Path (Split-Path -Parent $PSScriptRoot) 'store-assets')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$iconPath = Join-Path $root 'icons/icon128.png'
if (-not (Test-Path -LiteralPath $iconPath -PathType Leaf)) {
  throw 'Generate the extension icons before generating store assets.'
}

function New-RoundedRectanglePath {
  param(
    [float]$X,
    [float]$Y,
    [float]$Width,
    [float]$Height,
    [float]$Radius
  )

  $diameter = $Radius * 2
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $path.AddArc($X, $Y, $diameter, $diameter, 180, 90)
  $path.AddArc($X + $Width - $diameter, $Y, $diameter, $diameter, 270, 90)
  $path.AddArc($X + $Width - $diameter, $Y + $Height - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc($X, $Y + $Height - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  return $path
}

$chromeDirectory = Join-Path $OutputDirectory 'chrome'
$edgeDirectory = Join-Path $OutputDirectory 'edge'
$commonDirectory = Join-Path $OutputDirectory 'common'
foreach ($directory in $chromeDirectory, $edgeDirectory, $commonDirectory) {
  New-Item -ItemType Directory -Path $directory -Force | Out-Null
}

Copy-Item -LiteralPath $iconPath -Destination (Join-Path $chromeDirectory 'store-icon-128.png') -Force

$sourceIcon = [System.Drawing.Image]::FromFile($iconPath)
try {
  $edgeLogo = [System.Drawing.Bitmap]::new(300, 300, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $edgeGraphics = [System.Drawing.Graphics]::FromImage($edgeLogo)
  try {
    $edgeGraphics.Clear([System.Drawing.Color]::Transparent)
    $edgeGraphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $edgeGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $edgeGraphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $edgeGraphics.DrawImage($sourceIcon, 0, 0, 300, 300)
    $edgeLogo.Save((Join-Path $edgeDirectory 'edge-logo-300.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $edgeGraphics.Dispose()
    $edgeLogo.Dispose()
  }

  $promo = [System.Drawing.Bitmap]::new(440, 280, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($promo)
  $gradient = $null
  $glowBrush = $null
  $tealBrush = $null
  $whiteBrush = $null
  $whitePen = $null
  $backCard = $null
  $frontCard = $null
  try {
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

    $rectangle = [System.Drawing.Rectangle]::new(0, 0, 440, 280)
    $gradient = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
      $rectangle,
      [System.Drawing.Color]::FromArgb(255, 24, 55, 142),
      [System.Drawing.Color]::FromArgb(255, 49, 87, 213),
      18.0
    )
    $graphics.FillRectangle($gradient, $rectangle)

    $glowBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(38, 145, 166, 255))
    $graphics.FillEllipse($glowBrush, -70, -90, 330, 330)
    $graphics.FillEllipse($glowBrush, 260, 100, 250, 250)

    $graphics.DrawImage($sourceIcon, 34, 44, 192, 192)

    $backCard = New-RoundedRectanglePath 238 57 144 106 18
    $frontCard = New-RoundedRectanglePath 266 112 144 106 18
    $tealBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 45, 212, 191))
    $whiteBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(250, 248, 250, 255))
    $whitePen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(230, 248, 250, 255), 4.0)
    $whitePen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $graphics.FillPath($tealBrush, $backCard)
    $graphics.DrawPath($whitePen, $backCard)
    $graphics.FillPath($whiteBrush, $frontCard)
    $graphics.DrawPath($whitePen, $frontCard)

    $promo.Save((Join-Path $commonDirectory 'promo-440x280.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    foreach ($resource in $frontCard, $backCard, $whitePen, $whiteBrush, $tealBrush, $glowBrush, $gradient, $graphics, $promo) {
      if ($null -ne $resource) {
        $resource.Dispose()
      }
    }
  }
} finally {
  $sourceIcon.Dispose()
}

Write-Output "Store assets generated in: $OutputDirectory"
