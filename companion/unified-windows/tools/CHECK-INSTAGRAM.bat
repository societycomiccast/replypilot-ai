@echo off
setlocal EnableExtensions
set "PYCOMMAND="
where py >nul 2>&1
if not errorlevel 1 set "PYCOMMAND=py -3"
if not defined PYCOMMAND (
  where python >nul 2>&1
  if not errorlevel 1 set "PYCOMMAND=python"
)
if not defined PYCOMMAND (
  echo [Instagram] MISSING: Python 3.11+ with venv/pip.
  exit /b 1
)
%PYCOMMAND% -c "import sys; sys.exit(0 if sys.version_info >= (3,11) else 1)" >nul 2>&1
if errorlevel 1 (
  echo [Instagram] Python 3.11+ is required. Please upgrade Python.
  exit /b 1
)
%PYCOMMAND% -m venv --help >nul 2>&1
if errorlevel 1 (
  echo [Instagram] Python venv module is unavailable.
  exit /b 1
)
echo [Instagram] OK: Python 3.11+ and venv available.
exit /b 0
