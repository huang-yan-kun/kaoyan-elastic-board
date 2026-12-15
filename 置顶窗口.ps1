# 让看板窗口保持在最上层；再运行一次即取消置顶
$ErrorActionPreference = 'Stop'
Add-Type -Path (Join-Path $PSScriptRoot 'tools\KbWin.cs')

$h = [KbWin]::Find('弹性看板')
if ($h -eq [IntPtr]::Zero) {
  Write-Host '没找到看板窗口，先运行「打开看板.bat」。'
  Start-Sleep -Seconds 2
  exit
}

$TOPMOST = [IntPtr](-1)
$NOTOPMOST = [IntPtr](-2)
$top = [KbWin]::IsTopmost($h)
$target = if ($top) { $NOTOPMOST } else { $TOPMOST }
[void][KbWin]::SetWindowPos($h, $target, 0, 0, 0, 0, 0x0001 -bor 0x0002)
if ($top) { Write-Host '已取消置顶' } else { Write-Host '已置顶（关掉窗口或再次运行可取消）' }
Start-Sleep -Milliseconds 700