# 启动控制台（Flask），监听 127.0.0.1:8787
# 用法：  powershell -ExecutionPolicy Bypass -File .\start-panel.ps1
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

# 出站代理：本地代理端口，用于访问被污染的 *.workers.dev 取验证码
$Proxy = "http://127.0.0.1:10808"
$env:HTTP_PROXY  = $Proxy
$env:HTTPS_PROXY = $Proxy
# 本地回环必须直连，否则面板调网关 127.0.0.1:3426 会被一起代理掉
$env:NO_PROXY    = "127.0.0.1,localhost,::1"

$Py = Join-Path $Root ".venv\Scripts\python.exe"
if (!(Test-Path $Py)) { $Py = "python" }

Write-Host "[panel] starting on http://127.0.0.1:8787 ..." -ForegroundColor Cyan
Write-Host "[panel] outbound proxy: $Proxy  NO_PROXY=$env:NO_PROXY" -ForegroundColor DarkGray
& $Py app.py
