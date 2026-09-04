@echo off
cd /d "%~dp0"
echo Starting splash launcher (StartVCPchat.exe)...
if exist "%~dp0StartVCPchat.exe" (
    start "" "%~dp0StartVCPchat.exe"
) else (
    echo [提示] StartVCPchat.exe 不存在，跳过启动画面（可运行 NativeSpalash\build_and_deploy.bat 编译部署）
)
echo Starting VChat Main...
start "" cmd /c npx electron .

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
echo Starting VCP Desktop...
timeout /t 2 >nul
start "" cmd /c npx electron . --desktop-only
echo All services started!
