@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "%~dp0StartVCPchat.exe" (
    echo Starting splash launcher (StartVCPchat.exe)...
    start "" "%~dp0StartVCPchat.exe"
) else (
    echo [提示] StartVCPchat.exe 不存在，直接启动 Electron（可运行 NativeSpalash\build_and_deploy.bat 编译部署）
    start "" "%~dp0node_modules\electron\dist\electron.exe" . --desktop-only
    exit /b 0
)

echo Waiting for .vcp_ready...
set /a count=0
:loop
if exist ".vcp_ready" goto ready
timeout /t 1 >nul
set /a count+=1
if %count% geq 60 (
    echo Timeout waiting for .vcp_ready, proceeding...
    goto ready
)
goto loop

:ready
echo Opening VCP Desktop window...
timeout /t 2 >nul
start "" "%~dp0node_modules\electron\dist\electron.exe" . --desktop-only
echo All services started!
exit /b 0
