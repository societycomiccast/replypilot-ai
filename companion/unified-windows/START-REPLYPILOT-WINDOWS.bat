@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title ReplyPilot - Windows Companion

:MENU
cls
echo ============================================================
echo         REPLYPILOT - WINDOWS COMPANION (NO DOCKER)
echo ============================================================
echo.
echo   [1] Start WhatsApp only          (requires Node.js 22+)
echo   [2] Start Instagram only         (requires Python 3.11+)
echo   [3] Start BOTH                  (requires Node.js + Python)
echo   [4] Set or update cloud URL and companion key
 echo   [5] Check installed requirements
 echo   [0] Exit
 echo.
 if exist ".env" (
   echo   Shared cloud connection: CONFIGURED
 ) else (
   echo   Shared cloud connection: NOT SET UP
 )
 echo.
 choice /C 123450 /N /M "Select an option [1,2,3,4,5,0]: "
 if errorlevel 6 goto END
 if errorlevel 5 goto CHECK
 if errorlevel 4 goto SETUP
 if errorlevel 3 goto BOTH
 if errorlevel 2 goto INSTAGRAM
 if errorlevel 1 goto WHATSAPP
 goto MENU

:: Open the same Connections page to display the live WhatsApp QR and Instagram login.
:OPEN_DASHBOARD
 set "RP_API="
 if exist "%~dp0.env" for /f "tokens=1,* delims==" %%A in ('findstr /B "REPLYPILOT_API_URL=" "%~dp0.env"') do set "RP_API=%%B"
 if defined RP_API (
   set "RP_WEB=%RP_API:~0,-4%"
   start "" "%RP_WEB%/?view=setup"
 )
 exit /b 0

:NEED_CONFIG
 if exist ".env" exit /b 0
 echo.
 echo First-time connection setup. Copy your Cloud API URL and companion key
 echo from ReplyPilot website - Connections - Generate companion key.
 call "%~dp0tools\SETUP-CONNECTION.bat"
 if errorlevel 1 exit /b 1
 exit /b 0

:WHATSAPP
 call :NEED_CONFIG
 if errorlevel 1 goto ERROR
 call "%~dp0tools\CHECK-WHATSAPP.bat"
 if errorlevel 1 goto ERROR
 start "ReplyPilot - WhatsApp" /D "%~dp0" "%ComSpec%" /k ""%~dp0tools\RUN-WHATSAPP.bat""
 echo.
 echo WhatsApp started in its own console. Keep that console open.
 call :OPEN_DASHBOARD
 pause
 goto MENU

:INSTAGRAM
 call :NEED_CONFIG
 if errorlevel 1 goto ERROR
 call "%~dp0tools\CHECK-INSTAGRAM.bat"
 if errorlevel 1 goto ERROR
 start "ReplyPilot - Instagram" /D "%~dp0" "%ComSpec%" /k ""%~dp0tools\RUN-INSTAGRAM.bat""
 echo.
 echo Instagram started in its own console. Keep that console open.
 call :OPEN_DASHBOARD
 pause
 goto MENU

:BOTH
 call :NEED_CONFIG
 if errorlevel 1 goto ERROR
 call "%~dp0tools\CHECK-WHATSAPP.bat"
 if errorlevel 1 goto ERROR
 call "%~dp0tools\CHECK-INSTAGRAM.bat"
 if errorlevel 1 goto ERROR
 start "ReplyPilot - WhatsApp" /D "%~dp0" "%ComSpec%" /k ""%~dp0tools\RUN-WHATSAPP.bat""
 timeout /t 2 >nul
 start "ReplyPilot - Instagram" /D "%~dp0" "%ComSpec%" /k ""%~dp0tools\RUN-INSTAGRAM.bat""
 echo.
 echo Both connectors were launched in two separate console windows.
 echo Keep BOTH windows open, with the PC online, to receive and send replies.
 call :OPEN_DASHBOARD
 pause
 goto MENU

:SETUP
 call "%~dp0tools\SETUP-CONNECTION.bat"
 if errorlevel 1 goto ERROR
 echo Settings saved. Existing connector consoles must be restarted for the change.
 pause
 goto MENU

:CHECK
 call "%~dp0tools\CHECK-WHATSAPP.bat"
 call "%~dp0tools\CHECK-INSTAGRAM.bat"
 echo.
 pause
 goto MENU

:ERROR
 echo.
 echo Startup did not complete. See the error above.
 echo No account was connected by this failed attempt.
 pause
 goto MENU

:END
 echo Closing launcher only. If connector windows are running,
 echo close each window or press Ctrl+C there to stop its connection.
 endlocal
 exit /b 0
