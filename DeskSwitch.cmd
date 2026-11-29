@echo off
setlocal
if not exist "%~dp0out\main\index.js" goto unbuilt
if not exist "%~dp0node_modules\electron\dist\electron.exe" goto unbuilt
set "ELECTRON_RUN_AS_NODE="
set "NODE_ENV=production"
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
exit /b 0
:unbuilt
echo DeskSwitch: execute npm ci e npm run build nesta pasta.
pause
exit /b 1
