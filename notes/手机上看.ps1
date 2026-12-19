$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$noteDir = $root

$ip = (Get-NetIPAddress -AddressFamily IPv4 |
       Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
       Select-Object -First 1).IPAddress
if (-not $ip) { $ip = '本机IP未取到，请手动查看' }

Write-Host ''
Write-Host '  手机看方法速查'
Write-Host '  ----------------------------------------'
Write-Host "  1. 手机和电脑连同一个 WiFi"
Write-Host "  2. 手机浏览器打开： http://$ip`:8000/"
Write-Host '  3. 打不开就去控制面板允许 Python 通过防火墙'
Write-Host ''
Write-Host '  保持本窗口开着；按 Ctrl+C 或关闭窗口即停止。'
Write-Host ''

Set-Location $noteDir
python -m http.server 8000

Write-Host ''
Write-Host '服务已停止。'
Read-Host '按回车关闭'
