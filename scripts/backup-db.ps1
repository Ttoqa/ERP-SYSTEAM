# Automated Daily Backup Script for NMU ERP (Windows Server / Task Scheduler)
# Supports both Docker PostgreSQL and local SQLite + Document Attachments (.uploads)
param(
    [string]$BackupDir = ".\backups",
    [int]$RetentionDays = 30,
    [switch]$UseDockerPostgres
)

$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
if (-not (Test-Path $BackupDir)) { New-Item -ItemType Directory -Path $BackupDir | Out-Null }

if ($UseDockerPostgres) {
    $sqlFile = Join-Path $BackupDir "nmu_erp_pg_$timestamp.sql"
    Write-Host "Backing up PostgreSQL from container nmu-erp-postgres -> $sqlFile"
    docker exec nmu-erp-postgres pg_dump -U nmu_erp nmu_erp > $sqlFile
} elseif (Test-Path ".\prisma\dev.db") {
    $dbFile = Join-Path $BackupDir "nmu_erp_sqlite_$timestamp.db"
    Write-Host "Backing up SQLite database -> $dbFile"
    Copy-Item ".\prisma\dev.db" $dbFile -Force
}

if (Test-Path ".\.uploads") {
    $zipFile = Join-Path $BackupDir "nmu_erp_uploads_$timestamp.zip"
    Write-Host "Archiving uploaded attachments -> $zipFile"
    Compress-Archive -Path ".\.uploads\*" -DestinationPath $zipFile -Force
}

# Enforce retention policy
Get-ChildItem -Path $BackupDir -File | Where-Object {
    $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays)
} | Remove-Item -Force

Write-Host "Backup completed successfully at $timestamp"
