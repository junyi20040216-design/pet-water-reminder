@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PATH=%USERPROFILE%\.cargo\bin;%PATH%
echo 正在启动皮卡丘喝水提醒...
npx tauri dev
