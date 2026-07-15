param(
  [string]$OutputDirectory = (Join-Path (Split-Path -Parent $PSScriptRoot) 'icons')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null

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

foreach ($size in 16, 32, 48, 128) {
  $bitmap = [System.Drawing.Bitmap]::new(
    $size,
    $size,
    [System.Drawing.Imaging.PixelFormat]::Format32bppArgb
  )
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)

  try {
    $graphics.Clear([System.Drawing.Color]::Transparent)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    # Chrome expects the visible artwork in the 128-pixel store icon to fit
    # within a 96-pixel square, leaving 16 transparent pixels on every side.
    # Smaller toolbar icons retain their fuller silhouette for legibility.
    if ($size -eq 128) {
      $scale = 96.0 / 116.0
      $offset = 16.0 - (6.0 * $scale)
    } else {
      $scale = $size / 128.0
      $offset = 0.0
    }

    $background = New-RoundedRectanglePath ($offset + (6 * $scale)) ($offset + (6 * $scale)) (116 * $scale) (116 * $scale) (27 * $scale)
    # A saturated royal blue base stays distinct on both light and dark browser chrome.
    $backgroundBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 49, 87, 213))
    $graphics.FillPath($backgroundBrush, $background)

    $lineWidth = [Math]::Max(1.0, 5.5 * $scale)
    $backPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(245, 248, 250, 255), $lineWidth)
    $backPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $backFill = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 45, 212, 191))

    $backCard = New-RoundedRectanglePath ($offset + (24 * $scale)) ($offset + (23 * $scale)) (62 * $scale) (62 * $scale) (12 * $scale)
    $graphics.FillPath($backFill, $backCard)
    $graphics.DrawPath($backPen, $backCard)

    $frontCard = New-RoundedRectanglePath ($offset + (43 * $scale)) ($offset + (42 * $scale)) (62 * $scale) (62 * $scale) (12 * $scale)
    $frontFill = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 248, 250, 255))
    $frontPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255, 24, 55, 142), $lineWidth)
    $frontPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $graphics.FillPath($frontFill, $frontCard)
    $graphics.DrawPath($frontPen, $frontCard)

    $outputPath = Join-Path $OutputDirectory "icon$size.png"
    $bitmap.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    foreach ($resource in $frontPen, $frontFill, $frontCard, $backCard, $backFill, $backPen, $backgroundBrush, $background, $graphics, $bitmap) {
      if ($null -ne $resource) {
        $resource.Dispose()
      }
    }
  }
}
