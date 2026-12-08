@echo off
rem ASCII-only launcher (chinese text in .cmd breaks on GBK consoles)
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sync.ps1"
if errorlevel 1 (
  echo.
  echo [failed] see messages above.
  pause
)
