@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  echo Python 3.11+ launcher not found. Install an allowed Python version, then retry.
  pause
  exit /b 1
)
py setup.py
if errorlevel 1 (
  echo Setup failed. Review the URL and key in your ReplyPilot website.
  pause
  exit /b 1
)
pause
