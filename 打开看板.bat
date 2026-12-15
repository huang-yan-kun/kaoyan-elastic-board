@echo off
rem 打开弹性看板（Edge 应用窗口模式，无地址栏，适合常驻桌面）
setlocal
set "APP=%~dp0index.html"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%LocalAppData%\Microsoft\Edge\Application\msedge.exe"

set "URL=file:///%APP:\=/%"

if not exist "%EDGE%" (
  start "" "%APP%"
  exit /b
)

rem 紧凑悬浮卡窗口；想用完整看板就把 ?c=1 去掉
start "" "%EDGE%" --app="%URL%?c=1" --window-size=420,660
exit /b
