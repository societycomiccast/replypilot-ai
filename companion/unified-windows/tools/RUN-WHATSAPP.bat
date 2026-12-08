@echo off
setlocal EnableExtensions
cd /d "%~dp0..\integrations\whatsapp"
title ReplyPilot - WhatsApp (No Meta API)
echo ==============================================
echo  ReplyPilot - WhatsApp Companion
 echo ==============================================
call "%~dp0CHECK-WHATSAPP.bat"
if errorlevel 1 goto ERROR
if not exist "%~dp0..\.env" (
  echo ERROR: Shared .env missing. Use the main launcher to configure.
  goto ERROR
)
if not exist "node_modules" (
  echo Installing WhatsApp packages on this PC (first run only)...
  call npm.cmd install --no-audit --no-fund
  if errorlevel 1 (
    echo npm install failed. Check network access and Node.js version.
    goto ERROR
  )
)
echo Starting WhatsApp QR integration. Press Ctrl+C to stop.
node index.mjs
if errorlevel 1 (
  echo WhatsApp connector ended with an error. Check the details above.
  goto ERROR
)
echo WhatsApp connector stopped.
goto END
:ERROR
 echo.
 echo WhatsApp was NOT started successfully.
:END
 pause
 exit /b
