@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title awsquick-2api 停止

echo ============================================
echo    awsquick-2api  一键停止
echo ============================================

call :killport 3426 网关
call :killport 8787 控制台

echo --------------------------------------------
echo 停止完成，本窗口几秒后自动关闭。
echo ============================================
ping -n 4 127.0.0.1 >nul
exit /b

:killport
set "P=%~1"
set "N=%~2"
set "FOUND="
for /f "tokens=5" %%p in ('netstat -ano ^| findstr "LISTENING" ^| findstr ":%P%"') do (
  set "FOUND=1"
  echo [停止] !N! ^(PID %%p^) ...
  taskkill /PID %%p /T /F >nul 2>&1
)
if not defined FOUND echo [--] !N! 未在运行 ^(%P%^)
exit /b
