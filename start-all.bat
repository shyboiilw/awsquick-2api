@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title awsquick-2api 启动

set "ROOT=%~dp0"
set "LOGDIR=%ROOT%logs"
if not exist "%LOGDIR%" mkdir "%LOGDIR%"

REM ---------- node 路径（写死；以后若 Loomy 升级导致路径变了，改这一行） ----------
set "NODE=D:\Program Files\Loomy\resources\node-runtime\node.exe"

echo ============================================
echo    awsquick-2api  一键启动
echo ============================================
echo    网关   : http://127.0.0.1:3426
echo    控制台 : http://127.0.0.1:8787
echo --------------------------------------------

REM ---------- 启动网关 ----------
call :portpid 3426 GWPID
if defined GWPID goto gw_skip
if not exist "%NODE%" goto gw_nonode
set "PORT=3426"
set "GATEWAY_DIR=%ROOT%data\oauth"
set "DATA_DIR=%ROOT%data"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -WindowStyle Hidden -FilePath '%NODE%' -ArgumentList 'bin/serve-oauth.mjs' -WorkingDirectory '%ROOT%vendor\quick-gateway' -RedirectStandardOutput '%LOGDIR%\gateway.out.log' -RedirectStandardError '%LOGDIR%\gateway.err.log'"
echo [启动] 网关
goto gw_done
:gw_nonode
echo [错误] node.exe 不存在：%NODE%
echo        请把本脚本顶部 NODE 改成正确的 node.exe 路径。
goto gw_done
:gw_skip
echo [跳过] 网关已在运行 ^(PID !GWPID!^)
:gw_done

REM ---------- 启动控制台 ----------
call :portpid 8787 PNPID
if defined PNPID goto pn_skip
set "HTTP_PROXY=http://127.0.0.1:10808"
set "HTTPS_PROXY=http://127.0.0.1:10808"
set "NO_PROXY=127.0.0.1,localhost,::1"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -WindowStyle Hidden -FilePath '%ROOT%.venv\Scripts\python.exe' -ArgumentList 'app.py' -WorkingDirectory '%ROOT%' -RedirectStandardOutput '%LOGDIR%\panel.out.log' -RedirectStandardError '%LOGDIR%\panel.err.log'"
echo [启动] 控制台
goto pn_done
:pn_skip
echo [跳过] 控制台已在运行 ^(PID !PNPID!^)
:pn_done

REM ---------- 快速等端口就绪（最多 6 秒，就绪即走） ----------
set /a tries=0
:waitloop
set "GWOK="
set "PNOK="
call :portpid 3426 GWOK
call :portpid 8787 PNOK
if defined GWOK if defined PNOK goto ready
set /a tries+=1
if !tries! geq 6 goto ready
ping -n 2 127.0.0.1 >nul
goto waitloop

:ready
if defined GWOK (echo [OK] 网关 3426 就绪) else (echo [!!] 网关未见端口，见 logs\gateway.err.log)
if defined PNOK (echo [OK] 控制台 8787 就绪) else (echo [!!] 控制台未见端口，见 logs\panel.err.log)
echo 完成，本窗口即关。控制台：http://127.0.0.1:8787   停止：stop-all.bat
ping -n 2 127.0.0.1 >nul
exit /b

:portpid
set "%~2="
for /f "tokens=5" %%p in ('netstat -ano ^| findstr "LISTENING" ^| findstr ":%~1"') do set "%~2=%%p"
exit /b
