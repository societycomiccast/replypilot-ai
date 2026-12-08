@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  echo Python 3.11+ launcher not found. Use an allowed Python 3.11+ runtime.
  pause
  exit /b 1
)
if not exist ".env" (
  echo First-time setup: enter your ReplyPilot cloud URL and companion key.
  py setup.py
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
py -m pip install -r requirements.txt
if errorlevel 1 (
  echo Could not install Instagram helper dependencies.
  pause
  exit /b 1
)
py index.py
pause
