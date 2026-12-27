@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Checkmate Theatre needs Node.js 18 or newer.
  echo Install the LTS release from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
if not defined PORT set "PORT=38471"
node -e "fetch('http://127.0.0.1:%PORT%/api/health',{signal:AbortSignal.timeout(1500)}).then(r=>r.json()).then(d=>process.exit(d.name==='Checkmate Theatre'?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:%PORT%"
  exit /b 0
)
echo.
echo  CHECKMATE THEATRE
echo  Local only: http://127.0.0.1:%PORT%
echo  Keep this window open while you play. Ctrl+C stops the server.
echo.
node server.mjs --open
pause
