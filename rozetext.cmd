@echo off
rem Double-click launcher: start the dashboard, then open it once it answers.
setlocal
cd /d "%~dp0"
title rozetext dashboard

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:3000' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; exit 1"
if not errorlevel 1 (
  start "" "http://localhost:3000"
  exit /b 0
)

start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 180; $i++) { try { $r = Invoke-WebRequest -Uri 'http://localhost:3000' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { Start-Process 'http://localhost:3000'; exit } } catch {}; Start-Sleep -Seconds 1 }"

call npm run dashboard:dev
