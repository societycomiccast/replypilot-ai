@echo off
setlocal EnableExtensions
cd /d "%~dp0.."
echo.
echo === ReplyPilot - Shared Cloud Connection Setup ===
echo You need the URL and companion key shown in your ReplyPilot website.
echo Do not paste secrets into a public repository, chat, or screenshot.
echo.
where node >nul 2>&1
if not errorlevel 1 (
  node "%~dp0setup.mjs"
  if errorlevel 1 exit /b 1
  exit /b 0
)
where py >nul 2>&1
if not errorlevel 1 (
  py -3 "%~dp0setup.py"
  if errorlevel 1 exit /b 1
  exit /b 0
)
where python >nul 2>&1
if not errorlevel 1 (
  python "%~dp0setup.py"
  if errorlevel 1 exit /b 1
  exit /b 0
)
echo ERROR: Install Node.js 22+ (WhatsApp) or Python 3.11+ (Instagram).
echo Neither runtime is on your PATH. No Docker is needed.
exit /b 1
