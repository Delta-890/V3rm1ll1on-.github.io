@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  node server.mjs
  goto :eof
)
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 -m http.server 8000 --directory site
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server 8000 --directory site
  goto :eof
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"

