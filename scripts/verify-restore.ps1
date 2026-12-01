param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [Parameter(Mandatory = $true)]
  [string]$AgeIdentityFile,
  [Parameter(Mandatory = $true)]
  [string]$DatabaseUrl,
  [Parameter(Mandatory = $true)]
  [switch]$ConfirmDisposableDatabase
)

$ErrorActionPreference = "Stop"

if (-not $ConfirmDisposableDatabase) {
  throw "Use only a newly created disposable database and pass -ConfirmDisposableDatabase."
}
if (-not (Test-Path -LiteralPath $BackupFile -PathType Leaf)) {
  throw "Encrypted backup file not found: $BackupFile"
}
if (-not (Test-Path -LiteralPath $AgeIdentityFile -PathType Leaf)) {
  throw "Age identity file not found: $AgeIdentityFile"
}

$dumpPath = Join-Path ([System.IO.Path]::GetTempPath()) ("pixtel-restore-" + [guid]::NewGuid().ToString("N") + ".dump")
try {
  & age --decrypt --identity $AgeIdentityFile --output $dumpPath $BackupFile
  if ($LASTEXITCODE -ne 0) { throw "age could not decrypt the selected backup." }
  & pg_restore --list $dumpPath
  if ($LASTEXITCODE -ne 0) { throw "pg_restore could not read the decrypted backup." }
  & pg_restore --no-owner --no-acl --dbname=$DatabaseUrl $dumpPath
  if ($LASTEXITCODE -ne 0) { throw "Restore failed. Check that the target is an empty disposable database." }
  Write-Output "Restore verification completed. Check Auth users, profiles and player_saves in the disposable project."
}
finally {
  if (Test-Path -LiteralPath $dumpPath -PathType Leaf) {
    Remove-Item -LiteralPath $dumpPath -Force
  }
}
