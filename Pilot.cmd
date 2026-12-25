@echo off
setlocal
cd /d "%~dp0"
set OPENAI_API_KEY=
set CODEX_API_KEY=
where codex >nul 2>nul
if errorlevel 1 for /f "delims=" %%D in ('powershell.exe -NoProfile -Command "(Get-AppxPackage OpenAI.Codex).InstallLocation"') do set "PATH=%%D\app\resources;%PATH%"
where codex >nul 2>nul
if errorlevel 1 (
  echo Install the Codex CLI, then sign in with ChatGPT.
  pause
  exit /b 1
)
call codex login status 2>&1 | findstr /i "ChatGPT" >nul
if errorlevel 1 (
  echo Sign in with ChatGPT to use your plan.
  call codex login
  call codex login status 2>&1 | findstr /i "ChatGPT" >nul
  if errorlevel 1 exit /b 1
)
call codex "Read PILOT.md and use node desktop/drive.js survey to check the Minecraft session. Ask me for my goal before taking any game actions. Only use the Golem driver for gameplay."
