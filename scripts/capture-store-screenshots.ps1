param(
  [string]$OutputPath = (Join-Path (Split-Path -Parent $PSScriptRoot) 'store-assets\screenshots\01-duplicate-warning-1280x800.png')
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$resolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)
New-Item -ItemType Directory -Path (Split-Path -Parent $resolvedOutput) -Force | Out-Null

$previousValue = $env:STORE_SCREENSHOT
try {
  $env:STORE_SCREENSHOT = $resolvedOutput
  & node (Join-Path $root 'tests\e2e-chromium.mjs')
  if ($LASTEXITCODE -ne 0) {
    throw "Real-browser screenshot capture failed with exit code $LASTEXITCODE."
  }
} finally {
  if ($null -eq $previousValue) {
    Remove-Item Env:STORE_SCREENSHOT -ErrorAction SilentlyContinue
  } else {
    $env:STORE_SCREENSHOT = $previousValue
  }
}

Write-Output "Store screenshot generated: $resolvedOutput"
