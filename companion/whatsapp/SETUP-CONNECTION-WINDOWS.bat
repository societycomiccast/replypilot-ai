@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 22+ not found. Install an allowed Node.js version, then retry.
  pause
  exit /b 1
)
node setup.mjs
if errorlevel 1 (
  echo Setup failed. Review the URL and key in your ReplyPilot website.
  pause
  exit /b 1
)
pause
