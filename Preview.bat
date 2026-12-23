@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo The preview needs Node.js. Install it from https://nodejs.org and try again.
  echo You do not need it to publish: GitHub does that part.
  pause
  exit /b
)
node tools\build.mjs --preview --open
pause
