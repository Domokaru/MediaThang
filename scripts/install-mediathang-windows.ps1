<#
.SYNOPSIS
  All-in-one Windows installer & rollback utility for MediaThang (Car Thing UI + Android 14 APK).

.DESCRIPTION
  Uses built-in Windows 10/11 OpenSSH (ssh/scp) to deploy the slim MediaThang UI bundle
  (either an extracted folder OR a downloaded .zip from GitHub Actions) to a Nocturne-flashed
  Car Thing over USB (nocturne.local). Never touches bootloader/GPT partitions (zero brick risk).

  Can be double-clicked via install-mediathang-windows.bat or run from PowerShell.
#>

[CmdletBinding()]
param(
    [string]$DeviceHost = "nocturne.local",
    [string]$DeviceUser = "root",
    [string]$UiPath = "",
    [string]$WebappName = "ui",
    [string]$ApkPath = "",
    [switch]$RollbackUi,
    [switch]$Interactive
)

# Keep Continue so Windows PowerShell 5.1 does not abort when ssh/scp writes
# normal host-key notices or progress banners to stderr. We check $LASTEXITCODE explicitly.
$ErrorActionPreference = "Continue"
if (Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
    $PSNativeCommandUseErrorActionPreference = $false
}

$target = "$DeviceUser@$DeviceHost"
$remoteWebapp = "/opt/nocturne/webapps/$WebappName"

function Exit-Installer([int]$Code) {
    if ($Interactive) {
        Write-Host ""
        Read-Host "Press Enter to close this window" | Out-Null
    }
    exit $Code
}

function Assert-OpenSsh {
    if (-not (Get-Command ssh -ErrorAction SilentlyContinue) -or -not (Get-Command scp -ErrorAction SilentlyContinue)) {
        Write-Host "[ERROR] Windows OpenSSH Client (ssh/scp) is missing." -ForegroundColor Red
        Write-Host "Enable it in Settings -> System -> Optional features -> OpenSSH Client." -ForegroundColor Yellow
        Exit-Installer 1
    }
}

function Test-CarThingConnection {
    Write-Host "[Car Thing] Checking USB connection to $target ..." -ForegroundColor Cyan
    & ssh -o ConnectTimeout=6 -o StrictHostKeyChecking=accept-new $target "uname -m && echo MEDIATHANG_LINK_OK"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Could not reach $target." -ForegroundColor Red
        Write-Host "Make sure your Car Thing is running Nocturne (dev image) and plugged directly into a USB data port." -ForegroundColor Yellow
        Exit-Installer 1
    }
}

# Auto-locate UI bundle when launched without -UiPath (e.g., double-clicking install-mediathang-windows.bat)
if (-not $RollbackUi -and [string]::IsNullOrWhiteSpace($UiPath) -and [string]::IsNullOrWhiteSpace($ApkPath)) {
    $candidates = @(
        $PSScriptRoot,
        (Join-Path (Split-Path -Parent $PSScriptRoot) "dist-device"),
        (Join-Path $env:USERPROFILE "Downloads\mediathang-carthing-ui"),
        (Join-Path $env:USERPROFILE "Downloads\mediathang-carthing-ui.zip")
    )
    foreach ($cand in $candidates) {
        if (-not (Test-Path $cand)) { continue }
        if ((Get-Item $cand).PSIsContainer) {
            if (Test-Path (Join-Path $cand "index.html")) {
                $UiPath = $cand
                break
            }
        } elseif ($cand.ToLower().EndsWith(".zip")) {
            $UiPath = $cand
            break
        }
    }
}

if ($RollbackUi) {
    Assert-OpenSsh
    Test-CarThingConnection
    Write-Host "[Rollback] Restoring previous UI backup at $remoteWebapp.previous ..." -ForegroundColor Yellow
    & ssh -o StrictHostKeyChecking=accept-new $target "if [ -d $remoteWebapp.previous ]; then rm -rf $remoteWebapp && mv $remoteWebapp.previous $remoteWebapp && sync && echo ROLLBACK_OK; else echo NO_UI_BACKUP_FOUND >&2; exit 1; fi"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] UI rollback failed." -ForegroundColor Red
        Exit-Installer 1
    }
    Write-Host "Car Thing UI rolled back cleanly! Reboot or tap refresh on the device." -ForegroundColor Green
    Exit-Installer 0
}

if ([string]::IsNullOrWhiteSpace($UiPath) -and [string]::IsNullOrWhiteSpace($ApkPath)) {
    Write-Host "MediaThang Windows Installer" -ForegroundColor Cyan
    Write-Host "Could not auto-locate index.html or mediathang-carthing-ui.zip." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Usage examples:"
    Write-Host "  Deploy UI folder: .\scripts\install-mediathang-windows.ps1 -UiPath `"$env:USERPROFILE\Downloads\mediathang-carthing-ui`""
    Write-Host "  Deploy UI zip:    .\scripts\install-mediathang-windows.ps1 -UiPath `"$env:USERPROFILE\Downloads\mediathang-carthing-ui.zip`""
    Write-Host "  Deploy UI + APK:  .\scripts\install-mediathang-windows.ps1 -UiPath `"$env:USERPROFILE\Downloads\mediathang-carthing-ui`" -ApkPath `"$env:USERPROFILE\Downloads\MediaThang.apk`""
    Write-Host "  Rollback UI:      .\scripts\install-mediathang-windows.ps1 -RollbackUi"
    Exit-Installer 1
}

if (-not [string]::IsNullOrWhiteSpace($UiPath)) {
    Assert-OpenSsh
    if (-not (Test-Path -Path $UiPath)) {
        Write-Host "[ERROR] UI path not found: $UiPath" -ForegroundColor Red
        Exit-Installer 1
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

        $indexFile = Join-Path $resolvedDir "index.html"
        $assetsDir = Join-Path $resolvedDir "assets"
        if (-not (Test-Path $indexFile)) {
            Write-Host "[ERROR] index.html not found inside $resolvedDir." -ForegroundColor Red
            Write-Host "Make sure you extracted the 'mediathang-carthing-ui' download." -ForegroundColor Yellow
            Exit-Installer 1
        }

        Write-Host "Deploying UI from: $resolvedDir" -ForegroundColor Gray
        Test-CarThingConnection

        Write-Host "[2/3] Uploading slim MediaThang UI bundle to $remoteWebapp ..." -ForegroundColor Cyan
        & ssh -o StrictHostKeyChecking=accept-new $target "mkdir -p $remoteWebapp.staging && rm -rf $remoteWebapp.staging/*"
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[ERROR] Could not prepare staging directory on Car Thing." -ForegroundColor Red
            Exit-Installer 1
        }

        & scp -o StrictHostKeyChecking=accept-new "$indexFile" "${target}:$remoteWebapp.staging/"
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[ERROR] scp upload of index.html failed." -ForegroundColor Red
            Exit-Installer 1
        }
        if (Test-Path $assetsDir) {
            & scp -o StrictHostKeyChecking=accept-new -r "$assetsDir" "${target}:$remoteWebapp.staging/"
            if ($LASTEXITCODE -ne 0) {
                Write-Host "[ERROR] scp upload of assets/ failed." -ForegroundColor Red
                Exit-Installer 1
            }
        }

        Write-Host "[3/3] Backing up existing UI and activating MediaThang ..." -ForegroundColor Cyan
        & ssh -o StrictHostKeyChecking=accept-new $target "rm -rf $remoteWebapp.previous && if [ -d $remoteWebapp ]; then mv $remoteWebapp $remoteWebapp.previous; fi && mv $remoteWebapp.staging $remoteWebapp && sync"
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[ERROR] Failed to swap MediaThang UI into $remoteWebapp." -ForegroundColor Red
            Exit-Installer 1
        }

        Write-Host ""
        Write-Host "SUCCESS! MediaThang UI installed on Car Thing." -ForegroundColor Green
        Write-Host "(Previous UI backed up at $remoteWebapp.previous - rollback anytime with -RollbackUi)" -ForegroundColor Gray
    } finally {
        if ($tempDir -and (Test-Path $tempDir)) {
            Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

if (-not [string]::IsNullOrWhiteSpace($ApkPath)) {
    if (-not (Test-Path -Path $ApkPath -PathType Leaf)) {
        Write-Host "[ERROR] APK file not found: $ApkPath" -ForegroundColor Red
        Exit-Installer 1
    }
    if (Get-Command adb -ErrorAction SilentlyContinue) {
        Write-Host "[Android] Installing $ApkPath over USB via adb ..." -ForegroundColor Cyan
        & adb install -r "$ApkPath"
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[ERROR] adb install failed. Ensure USB debugging is enabled, or copy MediaThang.apk to your phone and tap it." -ForegroundColor Red
            Exit-Installer 1
        }
        Write-Host "MediaThang.apk installed on Android!" -ForegroundColor Green
    } else {
        Write-Host "[Android] adb is not installed on this PC - no problem!" -ForegroundColor Yellow
        Write-Host "Copy $ApkPath to your Android 14 phone and tap it to install."
    }
}

Exit-Installer 0
