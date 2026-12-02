# 启动网关（Node），监听 127.0.0.1:3426
# 用法：  powershell -ExecutionPolicy Bypass -File .\start-gateway.ps1
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location (Join-Path $Root "vendor\quick-gateway")

$env:PORT = "3426"
$env:GATEWAY_DIR = (Join-Path $Root "data\oauth")
$env:DATA_DIR = (Join-Path $Root "data")

Write-Host "[gateway] starting on http://127.0.0.1:$env:PORT ..." -ForegroundColor Cyan
node bin/serve-oauth.mjs
