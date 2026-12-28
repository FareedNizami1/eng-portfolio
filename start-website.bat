@echo off
rem Double-click to open the website on this computer. Close this window to stop it.
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed first. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
if not exist node_modules call npm install
if errorlevel 1 (
  pause
  exit /b 1
)
start "" /b cmd /c "timeout /t 8 >nul & start http://localhost:3000"
call npm run dev
pause
