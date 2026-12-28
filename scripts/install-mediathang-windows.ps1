<#
.SYNOPSIS
  All-in-one Windows installer & rollback utility for MediaThang (Car Thing UI + Android 14 APK).

.DESCRIPTION
  Uses built-in Windows 10/11 OpenSSH (ssh/scp) to deploy the slim MediaThang UI bundle
  (either an extracted folder OR a downloaded .zip from GitHub Actions) to a Nocturne-flashed
  Car Thing over USB (nocturne.local). Never touches bootloader/GPT partitions (zero brick risk).

  Optionally installs MediaThang.apk onto a USB-connected Android 14 phone if adb is available.

.EXAMPLE
  # Deploy MediaThang UI directly from the GitHub Actions zip file:
  .\scripts\install-mediathang-windows.ps1 -UiPath "$env:USERPROFILE\Downloads\mediathang-carthing-ui.zip"

.EXAMPLE
  # Deploy UI to Car Thing AND sideload MediaThang.apk to your Android phone via USB:
  .\scripts\install-mediathang-windows.ps1 -UiPath ".\dist-device" -ApkPath "$env:USERPROFILE\Downloads\MediaThang.apk"

.EXAMPLE
  # Roll back the Car Thing UI to the previous backup in one command:
  .\scripts\install-mediathang-windows.ps1 -RollbackUi
#>

[CmdletBinding()]
param(
    [string]$DeviceHost = "nocturne.local",
    [string]$DeviceUser = "root",
    [string]$UiPath = "",
    [string]$WebappName = "nocturne",
    [string]$ApkPath = "",
    [switch]$RollbackUi
)

$ErrorActionPreference = "Stop"
$target = "$DeviceUser@$DeviceHost"
$remoteWebapp = "/opt/nocturne/webapps/$WebappName"

function Assert-OpenSsh {
    if (-not (Get-Command ssh -ErrorAction SilentlyContinue) -or -not (Get-Command scp -ErrorAction SilentlyContinue)) {
        throw "Windows OpenSSH Client (ssh/scp) is missing. Enable it in Settings -> System -> Optional features -> OpenSSH Client."
    }
}

function Test-CarThingConnection {
    Write-Host "[Car Thing] Checking USB connection to $target ..." -ForegroundColor Cyan
    ssh -o ConnectTimeout=6 $target "uname -m && echo MEDIATHANG_LINK_OK"
    if ($LASTEXITCODE -ne 0) {
        throw "Could not reach $target. Make sure your Car Thing is running Nocturne (dev image) and plugged directly into a USB data port."
    }
}

if ($RollbackUi) {
    Assert-OpenSsh
    Test-CarThingConnection
    Write-Host "[Rollback] Restoring previous UI backup at $remoteWebapp.previous ..." -ForegroundColor Yellow
    ssh $target "if [ -d $remoteWebapp.previous ]; then rm -rf $remoteWebapp && mv $remoteWebapp.previous $remoteWebapp && sync && echo ROLLBACK_OK; else echo NO_UI_BACKUP_FOUND >&2; exit 1; fi"
    if ($LASTEXITCODE -ne 0) { throw "UI rollback failed." }
    Write-Host "Car Thing UI rolled back cleanly! Reboot or tap refresh on the device." -ForegroundColor Green
    exit 0
}

if ([string]::IsNullOrWhiteSpace($UiPath) -and [string]::IsNullOrWhiteSpace($ApkPath)) {
    Write-Host "MediaThang Windows Installer" -ForegroundColor Cyan
    Write-Host "Usage examples:"
    Write-Host "  Deploy UI zip:    .\scripts\install-mediathang-windows.ps1 -UiPath `"$env:USERPROFILE\Downloads\mediathang-carthing-ui.zip`""
    Write-Host "  Deploy UI + APK:  .\scripts\install-mediathang-windows.ps1 -UiPath `".\dist-device`" -ApkPath `"$env:USERPROFILE\Downloads\MediaThang.apk`""
    Write-Host "  Rollback UI:      .\scripts\install-mediathang-windows.ps1 -RollbackUi"
    exit 0
}

if (-not [string]::IsNullOrWhiteSpace($UiPath)) {
    Assert-OpenSsh
    if (-not (Test-Path -Path $UiPath)) {
        throw "UI path not found: $UiPath"
    }

    $tempDir = $null
    $resolvedDir = $UiPath
    try {
        if ((Get-Item $UiPath).PSIsContainer -eq $false -and $UiPath.ToLower().EndsWith(".zip")) {
            $tempDir = Join-Path $env:TEMP ("mediathang-ui-" + [guid]::NewGuid().ToString("N"))
            Write-Host "[1/3] Extracting $UiPath ..." -ForegroundColor Cyan
            Expand-Archive -Path $UiPath -DestinationPath $tempDir -Force
            $nestedDist = Join-Path $tempDir "dist-device"
            if (Test-Path (Join-Path $nestedDist "index.html")) {
                $resolvedDir = $nestedDist
            } else {
                $resolvedDir = $tempDir
            }
        }

        if (-not (Test-Path (Join-Path $resolvedDir "index.html"))) {
            throw "index.html not found inside $resolvedDir. Make sure you downloaded the 'mediathang-carthing-ui' artifact."
        }

        Test-CarThingConnection
        Write-Host "[2/3] Uploading slim MediaThang UI bundle to $remoteWebapp ..." -ForegroundColor Cyan
        ssh $target "mkdir -p $remoteWebapp.staging && rm -rf $remoteWebapp.staging/*"
        scp -r "$resolvedDir\*" "${target}:$remoteWebapp.staging/"
        if ($LASTEXITCODE -ne 0) { throw "scp upload failed." }

        Write-Host "[3/3] Backing up existing UI and activating MediaThang ..." -ForegroundColor Cyan
        ssh $target "rm -rf $remoteWebapp.previous && if [ -d $remoteWebapp ]; then mv $remoteWebapp $remoteWebapp.previous; fi && mv $remoteWebapp.staging $remoteWebapp && sync"
        Write-Host "MediaThang UI installed on Car Thing! (Previous UI saved at $remoteWebapp.previous)" -ForegroundColor Green
    } finally {
        if ($tempDir -and (Test-Path $tempDir)) {
            Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

if (-not [string]::IsNullOrWhiteSpace($ApkPath)) {
    if (-not (Test-Path -Path $ApkPath -PathType Leaf)) {
        throw "APK file not found: $ApkPath"
    }
    if (Get-Command adb -ErrorAction SilentlyContinue) {
        Write-Host "[Android] Installing $ApkPath over USB via adb ..." -ForegroundColor Cyan
        adb install -r "$ApkPath"
        if ($LASTEXITCODE -ne 0) { throw "adb install failed. Ensure USB debugging is enabled on your phone, or copy the APK to Downloads and tap it directly." }
        Write-Host "MediaThang.apk installed on Android!" -ForegroundColor Green
    } else {
        Write-Host "[Android] adb is not installed on this PC — no problem!" -ForegroundColor Yellow
        Write-Host "Copy $ApkPath to your Android 14 phone (USB, Google Drive, or direct download from GitHub Actions) and tap it to install."
    }
}
