$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content -LiteralPath (Join-Path $root 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$archivePath = Join-Path $root "dist\duplicate-tab-guard-$($manifest.version).zip"

& (Join-Path $PSScriptRoot 'build-release.ps1')
if (-not $?) {
  throw 'Release build failed.'
}

$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$unpackedPath = [System.IO.Path]::GetFullPath((Join-Path $tempRoot "duplicate-tab-guard-release-test-$([guid]::NewGuid().ToString('N'))"))
if (-not $unpackedPath.StartsWith($tempRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Refusing to use release-test path outside the system temporary directory: $unpackedPath"
}

$previousRoot = $env:EXTENSION_ROOT
try {
  New-Item -ItemType Directory -Path $unpackedPath -Force | Out-Null
  Expand-Archive -LiteralPath $archivePath -DestinationPath $unpackedPath -Force
  $env:EXTENSION_ROOT = $unpackedPath
  & node (Join-Path $root 'tests\e2e-chromium.mjs')
  if ($LASTEXITCODE -ne 0) {
    throw "Packaged-extension E2E test failed with exit code $LASTEXITCODE."
  }
} finally {
  if ($null -eq $previousRoot) {
    Remove-Item Env:EXTENSION_ROOT -ErrorAction SilentlyContinue
  } else {
    $env:EXTENSION_ROOT = $previousRoot
  }

  if ((Test-Path -LiteralPath $unpackedPath) -and $unpackedPath.StartsWith($tempRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
    Remove-Item -LiteralPath $unpackedPath -Recurse -Force
  }
}

Write-Output "Packaged extension verified: $archivePath"
