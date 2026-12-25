@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title FTP Trace Platform - One Click Launcher

echo ============================================================
echo   FTP Trace Platform - One Click Launcher
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found.
  echo Please install Node.js 18+ from https://nodejs.org
  echo.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm not found. Please reinstall Node.js.
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do set "NODE_VER=%%v"
echo [OK] Node.js %NODE_VER%

set "NEED_INSTALL=0"
if not exist "contracts\node_modules" set "NEED_INSTALL=1"
if not exist "backend\node_modules" set "NEED_INSTALL=1"
if not exist "frontend\node_modules" set "NEED_INSTALL=1"

if "%NEED_INSTALL%"=="1" (
  echo.
  echo [1/3] Installing dependencies, please wait...
  call npm run install:all
  if errorlevel 1 (
    echo.
    echo [ERROR] Dependency installation failed.
    echo Try: npm config set registry https://registry.npmmirror.com
    echo Then run this file again.
    pause
    exit /b 1
  )
) else (
  echo [OK] Dependencies already installed.
)

if "%DRY_RUN%"=="1" (
  echo [DRY RUN] Checks passed. Services were not started.
  exit /b 0
)

echo.
echo [2/3] Prepare demo data
echo WARNING: This will reset local demo data:
echo   - contracts\data
echo   - %USERPROFILE%\.ftp-trace\db.json
echo.
set "CONFIRM="
set /p "CONFIRM=Type Y to continue, any other key to cancel: "
if /I not "%CONFIRM%"=="Y" (
  echo Cancelled.
  pause
  exit /b 0
)

echo.
echo [3/3] Starting services...
echo URLs:
echo   Frontend : http://127.0.0.1:5173
echo   Backend  : http://127.0.0.1:8080/api/health
echo Browser will open automatically in about 12 seconds.
echo Press Ctrl+C in this window to stop all services.
echo.

start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 12; Start-Process 'http://127.0.0.1:5173'"
call npm run demo

if errorlevel 1 (
  echo.
  echo [ERROR] Startup failed.
  echo Check Node.js version, occupied ports, and npm registry.
  echo Ports: 2727-2729, 3001-3003, 8080, 5173
) else (
  echo.
  echo Services stopped.
)
pause
