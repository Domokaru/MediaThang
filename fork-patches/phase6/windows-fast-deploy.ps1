<#
.SYNOPSIS
  Zero-install Windows fast-deploy & rollback helper for Nocturne dev images.

.DESCRIPTION
  Uses ONLY built-in Windows 10/11 OpenSSH (ssh.exe / scp.exe) over the Car Thing's
  USB-CDC-NCM network link (nocturne.local). Never writes to bootloader or GPT
  partitions (zero brick risk).

  Always backs up `nocturned.current` to `nocturned.previous` before replacing
  the daemon binary so you can recover in one command with `-Rollback`.

.EXAMPLE
  # Deploy both UI dist and aarch64 nocturned downloaded from GitHub Actions:
  .\windows-fast-deploy.ps1 -UiDistPath "C:\nocturne-artifacts\dist" -DaemonPath "C:\nocturne-artifacts\nocturned"

.EXAMPLE
  # Roll back immediately to the previous daemon binary:
  .\windows-fast-deploy.ps1 -Rollback
#>

[CmdletBinding()]
param(
    [string]$DeviceHost = "nocturne.local",
    [string]$DeviceUser = "root",
    [string]$UiDistPath = "",
    [string]$WebappName = "nocturne",
    [string]$DaemonPath = "",
    [switch]$Rollback
)

$ErrorActionPreference = "Stop"
$target = "$DeviceUser@$DeviceHost"
$daemonDir = "/var/lib/bandaid/nocturne/daemon"

function Assert-OpenSshAvailable {
    if (-not (Get-Command ssh -ErrorAction SilentlyContinue) -or -not (Get-Command scp -ErrorAction SilentlyContinue)) {
        throw "Windows OpenSSH Client (ssh/scp) was not found. Enable it in Windows Settings -> Optional features -> OpenSSH Client."
    }
}

function Test-DeviceReachable {
    Write-Host "[1/3] Checking USB-CDC-NCM SSH connection to $target ..." -ForegroundColor Cyan
    ssh -o ConnectTimeout=5 -o BatchMode=no $target "uname -m && echo CONNECTED_OK"
    if ($LASTEXITCODE -ne 0) {
        throw "Could not reach $target. Ensure the Car Thing is booted into nocturne-dev-image and plugged directly into a Windows USB data port."
    }
}

Assert-OpenSshAvailable

if ($Rollback) {
    Test-DeviceReachable
    Write-Host "[Rollback] Restoring $daemonDir/nocturned.previous -> nocturned.current ..." -ForegroundColor Yellow
    $rollbackCmd = "if [ -f $daemonDir/nocturned.previous ]; then cp -f $daemonDir/nocturned.previous $daemonDir/nocturned.current && chmod +x $daemonDir/nocturned.current && systemctl restart nocturned && echo ROLLBACK_OK; else echo NO_BACKUP_FOUND >&2; exit 1; fi"
    ssh $target $rollbackCmd
    if ($LASTEXITCODE -ne 0) {
        throw "Rollback failed. Check SSH output above."
    }
    Write-Host "Rollback complete and nocturned restarted." -ForegroundColor Green
    exit 0
}

if ([string]::IsNullOrWhiteSpace($UiDistPath) -and [string]::IsNullOrWhiteSpace($DaemonPath)) {
    Write-Host "Nothing to deploy. Pass -UiDistPath, -DaemonPath, or -Rollback." -ForegroundColor Yellow
    exit 1
}

Test-DeviceReachable

if (-not [string]::IsNullOrWhiteSpace($UiDistPath)) {
    if (-not (Test-Path -Path $UiDistPath -PathType Container)) {
        throw "UI dist folder not found: $UiDistPath"
    }
    $remoteWebapp = "/opt/nocturne/webapps/$WebappName"
    Write-Host "[2/3] Pushing UI bundle ($UiDistPath) -> $remoteWebapp ..." -ForegroundColor Cyan
    ssh $target "mkdir -p $remoteWebapp.staging && rm -rf $remoteWebapp.staging/*"
    scp -r "$UiDistPath\*" "${target}:$remoteWebapp.staging/"
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to upload UI bundle via scp."
    }
    ssh $target "rm -rf $remoteWebapp.previous && if [ -d $remoteWebapp ]; then mv $remoteWebapp $remoteWebapp.previous; fi && mv $remoteWebapp.staging $remoteWebapp && sync"
    Write-Host "UI bundle deployed cleanly (previous bundle saved at $remoteWebapp.previous)." -ForegroundColor Green
}

if (-not [string]::IsNullOrWhiteSpace($DaemonPath)) {
    if (-not (Test-Path -Path $DaemonPath -PathType Leaf)) {
        throw "Daemon binary not found: $DaemonPath"
    }
    Write-Host "[3/3] Backing up existing daemon and deploying $DaemonPath ..." -ForegroundColor Cyan
    ssh $target "mkdir -p $daemonDir && if [ -f $daemonDir/nocturned.current ]; then cp -f $daemonDir/nocturned.current $daemonDir/nocturned.previous; fi"
    scp "$DaemonPath" "${target}:$daemonDir/nocturned.incoming"
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to upload nocturned binary via scp."
    }
    ssh $target "chmod +x $daemonDir/nocturned.incoming && mv -f $daemonDir/nocturned.incoming $daemonDir/nocturned.current && sync && systemctl restart nocturned"
    Write-Host "Daemon deployed and restarted! Run '.\windows-fast-deploy.ps1 -Rollback' if anything misbehaves." -ForegroundColor Green
}
