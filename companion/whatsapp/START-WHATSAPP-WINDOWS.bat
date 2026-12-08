@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 22+ not found. Use portable Node.js if your PC permits it.
  pause
  exit /b 1
)
if not exist ".env" (
  echo First-time setup: enter your ReplyPilot cloud URL and companion key.
  node setup.mjs
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
if not exist "node_modules" call npm install
if errorlevel 1 (
  echo Could not install WhatsApp helper dependencies.
  pause
  exit /b 1
)
node index.mjs
pause
