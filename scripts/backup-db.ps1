# Automated Daily Backup Script for NMU ERP (Windows Server / Local MySQL / Docker MySQL)
# Supports Docker MySQL (nmu-erp-mysql) OR local MySQL / XAMPP + Document Attachments (.uploads)
param(
    [string]$BackupDir = ".\backups",
    [int]$RetentionDays = 30,
    [switch]$UseDockerMysql,
    [string]$MysqlHost = "localhost",
    [int]$MysqlPort = 3306,
    [string]$MysqlUser = "nmu_erp",
    [string]$MysqlPassword = "",
    [string]$MysqlDatabase = "nmu_erp"
)

$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
if (-not (Test-Path $BackupDir)) { New-Item -ItemType Directory -Path $BackupDir | Out-Null }

$sqlFile = Join-Path $BackupDir "nmu_erp_mysql_$timestamp.sql"

if ($UseDockerMysql) {
    Write-Host "Backing up MySQL from Docker container nmu-erp-mysql -> $sqlFile"
    $passArg = if ($MysqlPassword) { "-p$MysqlPassword" } else { "" }
    docker exec nmu-erp-mysql mysqldump --single-transaction --routines --triggers -u $MysqlUser $passArg $MysqlDatabase > $sqlFile
} else {
    $mysqldump = Get-Command mysqldump -ErrorAction SilentlyContinue
    $dumpBin = if ($mysqldump) { $mysqldump.Source } elseif (Test-Path "C:\xampp\mysql\bin\mysqldump.exe") { "C:\xampp\mysql\bin\mysqldump.exe" } else { $null }
    if ($dumpBin) {
        Write-Host "Backing up local MySQL ($MysqlHost`:$MysqlPort/$MysqlDatabase) -> $sqlFile"
        $argsList = @("-h", $MysqlHost, "-P", $MysqlPort, "-u", $MysqlUser, "--single-transaction", "--default-character-set=utf8mb4", $MysqlDatabase)
        if ($MysqlPassword) { $argsList = @("-p$MysqlPassword") + $argsList }
        & $dumpBin @argsList | Out-File -FilePath $sqlFile -Encoding utf8
    } else {
        Write-Warning "mysqldump not found in PATH or C:\xampp\mysql\bin — use the built-in Web Export (/api/system/export-mysql) or pass -UseDockerMysql."
    }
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
