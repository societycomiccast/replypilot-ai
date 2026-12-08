@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title ReplyPilot - Local Connection Manager
where node >nul 2>&1
if errorlevel 1 goto MISSING
node --version
node "%~dp0control-center.mjs"
if errorlevel 1 goto FAILED
goto END
:MISSING
echo.
echo ERROR: Node.js 22 or newer is needed for the local control dashboard.
echo You can use the official Node.js installer or portable ZIP when permitted.
echo Docker is NOT required.
goto FAILED
:FAILED
echo.
echo ReplyPilot stopped or could not start. See details above.
pause
:END
endlocal
