@echo off
setlocal EnableExtensions
where node >nul 2>&1
if errorlevel 1 (
  echo [WhatsApp] MISSING: Node.js 22+. Download Node.js from nodejs.org.
  exit /b 1
)
where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo [WhatsApp] MISSING: npm.cmd, normally installed with Node.js.
  exit /b 1
)
set "NODE_MAJOR="
for /f "tokens=*" %%V in ('node -p "parseInt(process.versions.node.split('.')[0], 10)" 2^>nul') do set "NODE_MAJOR=%%V"
if not defined NODE_MAJOR (
  echo [WhatsApp] Could not read Node.js version.
  exit /b 1
)
if %NODE_MAJOR% LSS 22 (
  echo [WhatsApp] Node.js v%NODE_MAJOR% found; version 22+ required.
  exit /b 1
)
echo [WhatsApp] OK: Node.js v%NODE_MAJOR% and npm available.
exit /b 0
