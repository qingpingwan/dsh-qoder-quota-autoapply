# Privacy audit: refuse to publish if any publishable file contains secrets.
# Run before every commit/push:  pwsh -File scripts/privacy-audit.ps1
# Exits non-zero when a secret pattern is found in a publishable file.
#
# NOTE: patterns below are GENERIC token shapes only. This script must never
# contain a real password, student id, account id, or token value itself.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

# Directories/files that are NEVER published (local-only, may contain secrets).
$excludeDirs = @('probe', 'node_modules', '.git', 'scripts')
$excludeFiles = @('test-dryrun.mjs')

# Generic secret / credential shapes. Any match in a publishable file = fail.
$patterns = @(
  'pt-[A-Za-z0-9_\-]{20,}',                       # qoder personal access token
  'jt-[A-Za-z0-9]{15,}',                          # qoder jobToken
  'pat-[0-9a-f]{16}',                             # qoder account id
  'eyJhbGciOi[A-Za-z0-9_\-\.]{20,}',              # JWT (wsyy session etc.)
  '-----BEGIN [A-Z ]*PRIVATE KEY-----',           # private key
  '(?i)(password|passwd|pwd)\s*[:=]\s*[''"][^''"]{6,}[''"]',  # hardcoded password
  '(?i)(api[_-]?key|secret|token)\s*[:=]\s*[''"][A-Za-z0-9_\-]{16,}[''"]'  # hardcoded key/token
)

$bad = @()
Get-ChildItem $root -Recurse -File | ForEach-Object {
  $rel = $_.FullName.Substring($root.Length + 1)
  $top = $rel.Split([IO.Path]::DirectorySeparatorChar)[0]
  if ($excludeDirs -contains $top) { return }
  if ($excludeFiles -contains $_.Name) { return }
  $content = Get-Content $_.FullName -Raw -ErrorAction SilentlyContinue
  if ($null -eq $content) { return }
  foreach ($p in $patterns) {
    if ($content -match $p) { $bad += "$rel  matches  $p" }
  }
}

if ($bad.Count -gt 0) {
  Write-Host 'PRIVACY AUDIT FAILED — secret/personal data found in publishable files:' -ForegroundColor Red
  $bad | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
  exit 1
}
Write-Host 'Privacy audit OK: no secrets in publishable files.' -ForegroundColor Green
exit 0