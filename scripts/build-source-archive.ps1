param(
  [string]$OutputDirectory = (Join-Path (Split-Path -Parent $PSScriptRoot) 'dist')
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content -LiteralPath (Join-Path $root 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$archivePath = Join-Path $OutputDirectory "DuplicateTabGuard-source-$($manifest.version).zip"
$releaseTimestamp = [System.DateTimeOffset]::Parse('2020-01-01T00:00:00Z')

$rootFiles = @(
  '.gitignore',
  'PRIVACY.md',
  'README.md',
  'background.js',
  'manifest.json',
  'package.json',
  'popup.css',
  'popup.html',
  'popup.js',
  'warning.css',
  'warning.html',
  'warning.js'
)
$sourceDirectories = @(
  'docs',
  'icons',
  'lib',
  'scripts',
  'store-assets',
  'store-listing',
  'tests'
)

$sourceFiles = [System.Collections.Generic.List[string]]::new()
foreach ($relativePath in $rootFiles) {
  $path = Join-Path $root $relativePath
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
    throw "Required source file is missing: $relativePath"
  }
  $sourceFiles.Add($relativePath)
}

foreach ($relativeDirectory in $sourceDirectories) {
  $directory = Join-Path $root $relativeDirectory
  if (-not (Test-Path -LiteralPath $directory -PathType Container)) {
    throw "Required source directory is missing: $relativeDirectory"
  }
  foreach ($file in Get-ChildItem -LiteralPath $directory -Recurse -File | Sort-Object FullName) {
    $relativePath = $file.FullName.Substring($root.Length + 1).Replace('\', '/')
    $sourceFiles.Add($relativePath)
  }
}

$forbiddenPatterns = @(
  '(^|/)\.git(/|$)',
  '(^|/)\.agents(/|$)',
  '(^|/)\.codex(/|$)',
  '(^|/)dist(/|$)',
  '(^|/)node_modules(/|$)',
  '\.log$'
)
foreach ($relativePath in $sourceFiles) {
  foreach ($pattern in $forbiddenPatterns) {
    if ($relativePath -match $pattern) {
      throw "Forbidden path selected for source archive: $relativePath"
    }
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
try {
  foreach ($relativePath in $sourceFiles) {
    $entryName = $relativePath.Replace('\', '/')
    $entry = $archive.CreateEntry($entryName, [System.IO.Compression.CompressionLevel]::Optimal)
    $entry.LastWriteTime = $releaseTimestamp
    $sourceStream = [System.IO.File]::OpenRead((Join-Path $root $relativePath))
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
  $entries = @($archive.Entries | ForEach-Object { $_.FullName })
  if ($entries.Count -ne $sourceFiles.Count) {
    throw 'Source archive file count differs from the source allowlist.'
  }
  if ($entries -notcontains 'manifest.json' -or $entries -notcontains 'package.json') {
    throw 'Source archive must contain manifest.json and package.json at its root.'
  }
  foreach ($entry in $entries) {
    if ($entry -match '\\') {
      throw "Non-portable archive entry path: $entry"
    }
    foreach ($pattern in $forbiddenPatterns) {
      if ($entry -match $pattern) {
        throw "Forbidden path found in source archive: $entry"
      }
    }
  }
} finally {
  $archive.Dispose()
}

$hash = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Output "Source archive: $archivePath"
Write-Output "Version: $($manifest.version)"
Write-Output "Files: $($sourceFiles.Count)"
Write-Output "SHA-256: $hash"
