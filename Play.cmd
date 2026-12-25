@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo Install Node.js LTS 22 or newer and reopen Play.cmd.
  start "" https://nodejs.org/en/download
  pause
  exit /b 1
)
if not exist node_modules\.golem-ready (
  echo Setting up Golem. This can take a few minutes on first launch.
  call npm.cmd ci --include=dev --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto failed
  call npm.cmd run postinstall
  if errorlevel 1 goto failed
  echo ok>node_modules\.golem-ready
)
node desktop\start.js
if errorlevel 1 goto failed
exit /b
:failed
echo Golem could not start. Check the message above.
pause
exit /b 1
