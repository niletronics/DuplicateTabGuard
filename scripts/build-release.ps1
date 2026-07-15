param(
  [string]$OutputDirectory = (Join-Path (Split-Path -Parent $PSScriptRoot) 'dist')
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$manifestPath = Join-Path $root 'manifest.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
$archiveName = "duplicate-tab-guard-$($manifest.version).zip"
$archivePath = Join-Path $OutputDirectory $archiveName

$runtimeFiles = @(
  'manifest.json',
  'background.js',
  'popup.html',
  'popup.css',
  'popup.js',
  'warning.html',
  'warning.css',
  'warning.js',
  'lib/duplicates.js',
  'lib/url.js',
  'icons/icon16.png',
  'icons/icon32.png',
  'icons/icon48.png',
  'icons/icon128.png'
)

foreach ($relativePath in $runtimeFiles) {
  $sourcePath = Join-Path $root $relativePath
  if (-not (Test-Path -LiteralPath $sourcePath -PathType Leaf)) {
    throw "Required release file is missing: $relativePath"
  }
}

New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
if (Test-Path -LiteralPath $archivePath) {
  Remove-Item -LiteralPath $archivePath -Force
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archiveStream = [System.IO.File]::Open($archivePath, [System.IO.FileMode]::CreateNew)
$archive = [System.IO.Compression.ZipArchive]::new(
  $archiveStream,
  [System.IO.Compression.ZipArchiveMode]::Create,
  $false
)
$releaseTimestamp = [System.DateTimeOffset]::Parse('2020-01-01T00:00:00Z')
try {
  foreach ($relativePath in $runtimeFiles) {
    $sourcePath = Join-Path $root $relativePath
    $entryName = $relativePath.Replace('\', '/')
    $entry = $archive.CreateEntry($entryName, [System.IO.Compression.CompressionLevel]::Optimal)
    $entry.LastWriteTime = $releaseTimestamp
    $sourceStream = [System.IO.File]::OpenRead($sourcePath)
    $entryStream = $entry.Open()
    try {
      $sourceStream.CopyTo($entryStream)
    } finally {
      $entryStream.Dispose()
      $sourceStream.Dispose()
    }
  }
} finally {
  $archive.Dispose()
  $archiveStream.Dispose()
}

$archive = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
try {
  $actualEntries = @($archive.Entries | ForEach-Object { $_.FullName } | Sort-Object)
  $expectedEntries = @($runtimeFiles | ForEach-Object { $_.Replace('\', '/') } | Sort-Object)
  if (($actualEntries -join "`n") -ne ($expectedEntries -join "`n")) {
    throw 'Release archive contents differ from the production allowlist.'
  }
  if ($actualEntries -notcontains 'manifest.json') {
    throw 'manifest.json must be located at the archive root.'
  }
  if ($actualEntries | Where-Object { $_ -match '\\' }) {
    throw 'Release archive entry names must use portable forward slashes.'
  }
} finally {
  $archive.Dispose()
}

$hash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Output "Release archive: $archivePath"
Write-Output "Version: $($manifest.version)"
Write-Output "Files: $($runtimeFiles.Count)"
Write-Output "SHA-256: $hash"
