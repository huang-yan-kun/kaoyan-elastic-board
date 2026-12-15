# 一键建仓库并推送（需要能访问 github.com）
param([switch]$Private)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

if (-not (Test-NetConnection -ComputerName github.com -Port 443 -InformationLevel Quiet -WarningAction SilentlyContinue)) {
  Write-Host '连不上 github.com:443。先开代理/VPN，再运行本脚本。'
  exit 1
}

$cred = "protocol=https`nhost=github.com`n`n" | git credential fill
$tok = ($cred | Where-Object { $_ -like 'password=*' }) -replace '^password=',''
if (-not $tok) {
  Write-Host '系统凭据里没有 GitHub token。先跑一次 git push（会弹登录），或 gh auth login。'
  exit 1
}

$h = @{ Authorization = "token $tok"; 'User-Agent' = 'kb-board'; Accept = 'application/vnd.github+json' }

try { $u = Invoke-RestMethod 'https://api.github.com/user' -Headers $h } catch {
  Write-Host ('token 无效或没权限：' + $_.Exception.Message); exit 1
}
Write-Host ('已登录：' + $u.login)

$name = 'kaoyan-elastic-board'
$exists = $true
try { Invoke-RestMethod "https://api.github.com/repos/$($u.login)/$name" -Headers $h | Out-Null }
catch { $exists = $false }

if (-not $exists) {
  $body = @{ name = $name; private = [bool]$Private; description = '考研弹性目标看板 + 弹性学习记录器' } | ConvertTo-Json
  try {
    Invoke-RestMethod 'https://api.github.com/user/repos' -Headers $h -Method Post -Body $body -ContentType 'application/json' | Out-Null
    Write-Host ('已创建仓库 ' + $u.login + '/' + $name)
  } catch {
    Write-Host ('建仓库失败：' + $_.Exception.Message)
    Write-Host '可以在网页上手动建一个同名空仓库，再重跑本脚本。'
    exit 1
  }
} else {
  Write-Host '仓库已存在，直接推送'
}

git remote remove origin 2>$null
git remote add origin "https://github.com/$($u.login)/$name.git"
git push -u origin main
if ($LASTEXITCODE -ne 0) { Write-Host '推送失败，检查网络或凭据'; exit 1 }

# 尝试打开 Pages（用 GitHub Actions 作为源）
try {
  $pb = @{ build_type = 'workflow' } | ConvertTo-Json
  Invoke-RestMethod "https://api.github.com/repos/$($u.login)/$name/pages" -Headers $h -Method Post -Body $pb -ContentType 'application/json' | Out-Null
  Write-Host 'Pages 已设置为 GitHub Actions'
} catch {
  Write-Host 'Pages 需要手动开：仓库 Settings -> Pages -> Source 选 GitHub Actions'
}

Write-Host ''
Write-Host ('完成。几分钟后手机打开： https://' + $u.login.ToLower() + '.github.io/' + $name + '/')
Start-Sleep -Seconds 4