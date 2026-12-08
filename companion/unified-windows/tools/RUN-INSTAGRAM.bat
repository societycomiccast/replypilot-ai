@echo off
setlocal EnableExtensions
cd /d "%~dp0..\integrations\instagram"
title ReplyPilot - Instagram (No Meta API)
echo ==============================================
echo  ReplyPilot - Instagram Companion
 echo ==============================================
call "%~dp0CHECK-INSTAGRAM.bat"
if errorlevel 1 goto ERROR
if not exist "%~dp0..\.env" (
  echo ERROR: Shared .env missing. Use the main launcher to configure.
  goto ERROR
)
set "PYCOMMAND="
where py >nul 2>&1
if not errorlevel 1 set "PYCOMMAND=py -3"
if not defined PYCOMMAND set "PYCOMMAND=python"
if not exist ".venv\Scripts\python.exe" (
  echo Creating isolated Python environment (first run only)...
  %PYCOMMAND% -m venv ".venv"
  if errorlevel 1 goto ERROR
  echo Installing Instagram packages (first run only)...
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto ERROR
)
echo Starting Instagram DM integration. Press Ctrl+C to stop.
".venv\Scripts\python.exe" index.py
if errorlevel 1 (
  echo Instagram connector ended with an error. Check the details above.
  goto ERROR
)
echo Instagram connector stopped.
goto END
:ERROR
 echo.
 echo Instagram was NOT started successfully.
:END
 pause
 exit /b
