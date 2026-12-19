$ErrorActionPreference = 'Stop'
$nl = [char]10

$inFile = Join-Path $env:TEMP 'gc_in.txt'
$outFile = Join-Path $env:TEMP 'gc_out.txt'
[System.IO.File]::WriteAllText($inFile, (@('protocol=https', 'host=github.com', '', '') -join $nl), (New-Object System.Text.UTF8Encoding($false)))

cmd /c "git credential fill < `"$inFile`" > `"$outFile`" 2>nul"
$lines = Get-Content $outFile -ErrorAction SilentlyContinue
Remove-Item $inFile, $outFile -Force -ErrorAction SilentlyContinue

$tok = ($lines | Where-Object { $_ -match '^password=' }) -replace '^password=', ''
if (-not $tok) { Write-Output 'NO_TOKEN'; exit 1 }
Write-Output ('token length: ' + $tok.Length)

$repo = 'https://github.com/huang-yan-kun/kaoyan-elastic-board.git'
$authUrl = 'https://x-access-token:' + $tok + '@github.com/huang-yan-kun/kaoyan-elastic-board.git'

Set-Location 'D:\projects\kaoyan-elastic-board'

$result = git -c http.proxy=http://127.0.0.1:8899 push $authUrl main:main --porcelain 2>&1
Write-Output '--- push output ---'
$result | ForEach-Object { Write-Output ($_ -replace [regex]::Escape($tok), '***') }

git remote remove origin 2>$null
git remote add origin $repo
Write-Output '--- remote ---'
git remote -v
