@echo off
title MediaThang - Overwrite GitHub Repository (Domokaru/MediaThang)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0push-to-github-windows.ps1"
if errorlevel 1 (
  echo.
  echo Press any key to close this window...
  pause >nul
)
