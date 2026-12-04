@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  node server.mjs
  goto :eof
)
py -3 -c "import http.server" >nul 2>nul
if %errorlevel%==0 (
  py -3 -m http.server 8000 --bind 127.0.0.1 --directory site
  goto :eof
)
python -c "import http.server" >nul 2>nul
if %errorlevel%==0 (
  python -m http.server 8000 --bind 127.0.0.1 --directory site
  goto :eof
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"

