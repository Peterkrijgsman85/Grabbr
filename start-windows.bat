@echo off
setlocal EnableExtensions
cd /d "%~dp0"

where node >nul 2>&1 || (
  echo Node.js ontbreekt. Installeer Node.js 26 LTS met npm 11.
  exit /b 1
)
node --version >nul 2>&1 || (
  echo Node.js kon niet starten. Herstel of herinstalleer Node.js 26 LTS en probeer opnieuw.
  exit /b 1
)
call npm --version >nul 2>&1 || (
  echo npm kon niet starten. Herstel de Node.js 26-installatie en probeer opnieuw.
  exit /b 1
)
for /f %%V in ('node -p "process.versions.node.split('.')[0]"') do set "NODE_MAJOR=%%V"
for /f "tokens=1 delims=." %%V in ('call npm --version') do set "NPM_MAJOR=%%V"
if not "%NODE_MAJOR%"=="26" (
  echo Grabbr 1.0.2 vereist Node.js 26 en npm 11.
  exit /b 1
)
if not "%NPM_MAJOR%"=="11" (
  echo Grabbr 1.0.2 vereist Node.js 26 en npm 11.
  exit /b 1
)

if not exist node_modules (
  echo Electron wordt eenmalig geinstalleerd...
  call npm install || exit /b 1
)
call npm start
