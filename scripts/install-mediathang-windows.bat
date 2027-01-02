@echo off
title MediaThang - Car Thing Installer
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-mediathang-windows.ps1" -Interactive %*
if errorlevel 1 (
  echo.
  echo Press any key to close this window...
  pause >nul
)
