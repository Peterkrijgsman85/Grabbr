@echo off
setlocal EnableExtensions
set "VALIDATION_STATE=%TEMP%\grabbr-validation-state-%RANDOM%-%RANDOM%.json"

cd /d "%~dp0"
if errorlevel 1 (
  echo FAILED: de Grabbr-bronmap kon niet worden geopend.
  goto :failed
)

echo Grabbr 1.0.0 - volledige lokale lockfile- en securityvalidatie
echo Bronmap: %CD%
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo FAILED: Node.js is niet gevonden. Installeer Node.js 26 met npm 11.
  goto :failed
)
where npm >nul 2>&1
if errorlevel 1 (
  echo FAILED: npm is niet gevonden. Installeer Node.js inclusief npm.
  goto :failed
)

echo --- Node.js-versie ---
node --version
if errorlevel 1 goto :failed

echo.
echo --- npm-versie ---
call npm --version
if errorlevel 1 goto :failed
for /f %%V in ('node -p "process.versions.node.split('.')[0]"') do set "NODE_MAJOR=%%V"
for /f "tokens=1 delims=." %%V in ('call npm --version') do set "NPM_MAJOR=%%V"
if not "%NODE_MAJOR%"=="26" (
  echo FAILED: deze source vereist Node.js 26 en npm 11.
  goto :failed
)
if not "%NPM_MAJOR%"=="11" (
  echo FAILED: deze source vereist Node.js 26 en npm 11.
  goto :failed
)

echo.
echo --- Beginsituatie van gegenereerde validatiemappen vastleggen ---
call node scripts\cleanup-validation-output.js snapshot "%VALIDATION_STATE%" "%~dp0"
if errorlevel 1 goto :failed

echo.
echo --- Volledige package-lock.json genereren ---
call npm install --package-lock-only --ignore-scripts --no-audit --no-fund
if errorlevel 1 goto :failed

echo.
echo --- Veilige niet-breaking auditfix in package-lock.json proberen ---
call npm run audit:fix:safe
if errorlevel 1 goto :failed

echo.
echo --- Bestaande node_modules veilig verwijderen ---
if exist "%~dp0node_modules" (
  rmdir /s /q "%~dp0node_modules"
  if exist "%~dp0node_modules" (
    echo FOUT: node_modules kon niet veilig worden verwijderd.
    goto :failed
  )
) else (
  echo Geen bestaande node_modules-map gevonden.
)

echo.
echo --- Schone installatie uit package-lock.json ---
call npm ci --ignore-scripts --no-audit --no-fund
if errorlevel 1 goto :failed

echo.
echo --- Volledige testsuite ---
call npm test
if errorlevel 1 goto :failed

echo.
echo --- Statische JavaScript-controles ---
call npm run check
if errorlevel 1 goto :failed

echo.
echo --- Release-readiness en repositoryhygiene ---
call npm run release:readiness
if errorlevel 1 goto :failed

echo.
echo Securityreview: alleen exact tar@7.5.24 in de vastgelegde dev/buildketen kan tijdelijk worden geaccepteerd; iedere versie-, advisory-, scope-, node-, keten- of datumafwijking blokkeert.
echo.
echo --- Production- en development-audit, begrensde review plus CycloneDX-SBOM ---
call npm run security:release
if errorlevel 1 goto :failed

echo.
echo --- Tijdelijke validatie-output opruimen ---
call node scripts\cleanup-validation-output.js cleanup "%VALIDATION_STATE%" "%~dp0"
if errorlevel 1 goto :failed

if exist "%VALIDATION_STATE%" del /q "%VALIDATION_STATE%" >nul 2>&1

echo.
echo ============================================================
echo SUCCESS: package-lock.json is gegenereerd en lokaal gevalideerd.
echo ============================================================
echo.
pause
exit /b 0

:failed
if exist "%VALIDATION_STATE%" del /q "%VALIDATION_STATE%" >nul 2>&1
echo.
echo ============================================================
echo FAILED: lokale validatie is gestopt. Lees de fout hierboven.
echo package-lock.json is niet verwijderd; corrigeer de fout en probeer opnieuw.
echo Gegenereerde output blijft bij een fout beschikbaar voor troubleshooting.
echo ============================================================
echo.
pause
exit /b 1
