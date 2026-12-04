# ============================================================
# Today Energy Card - one-click deploy script
# Usage: double-click deploy.cmd
# Does: build -> copy dist to root -> commit -> push -> restore dev index.html
# ============================================================

$ProjectRoot = $PSScriptRoot

function Write-Step($n, $msg) { Write-Host "[$n/5] $msg" -ForegroundColor Green }

# Run a git command without PowerShell treating stderr warnings as fatal errors.
# Returns the exit code. Output is shown on screen.
function Run-Git {
    param([string]$CmdLine)
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "git"
    $psi.Arguments = $CmdLine
    $psi.WorkingDirectory = $ProjectRoot
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.CreateNoWindow = $true
    $p = [System.Diagnostics.Process]::Start($psi)
    $stdout = $p.StandardOutput.ReadToEnd()
    $stderr = $p.StandardError.ReadToEnd()
    $p.WaitForExit()
    if ($stdout) { Write-Host $stdout }
    if ($stderr) { Write-Host $stderr -ForegroundColor DarkYellow }
    return $p.ExitCode
}

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  Today Energy Card - Deploy" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

try {
    # 0. Suppress CRLF warnings (harmless, just noisy)
    Run-Git "config core.autocrlf false" | Out-Null
    Run-Git "config core.safecrlf false" | Out-Null

    # 1. cd to project
    Set-Location $ProjectRoot
    Write-Step 1 "Project dir: $ProjectRoot"

    # 2. build
    Write-Step 2 "Running build..."
    & npm run build
    if ($LASTEXITCODE -ne 0) { throw "build failed (exit $LASTEXITCODE)" }
    Write-Host "    build OK" -ForegroundColor Green

    # 3. copy dist output to root (GitHub Pages reads from root)
    Write-Step 3 "Copying build output to root..."
    Copy-Item -Path "dist\index.html" -Destination "index.html" -Force
    if (Test-Path "assets") { Remove-Item -Path "assets" -Recurse -Force }
    New-Item -ItemType Directory -Force -Path "assets" | Out-Null
    Copy-Item -Path "dist\assets\*" -Destination "assets\" -Force
    # 小幽素材：Mascot2D 运行时按相对路径加载，必须一起放到仓库根目录
    if (Test-Path "mascot") { Remove-Item -Path "mascot" -Recurse -Force }
    Copy-Item -Path "dist\mascot" -Destination "mascot" -Recurse -Force
    Write-Host "    copy OK" -ForegroundColor Green

    # 4. git commit + push
    Write-Step 4 "Committing and pushing to GitHub..."
    $now = Get-Date -Format "yyyy-MM-dd HH:mm"
    $code = Run-Git "add -A"
    if ($code -ne 0) { throw "git add failed (exit $code)" }
    $code = Run-Git "commit -m `"deploy: auto deploy $now`" --allow-empty"
    if ($code -ne 0) { throw "git commit failed (exit $code)" }
    $code = Run-Git "push origin main"
    if ($code -ne 0) { throw "git push failed (exit $code) - check network or auth" }
    Write-Host "    push OK" -ForegroundColor Green

    # 5. restore root index.html to dev version (local only, not committed)
    Write-Step 5 "Restoring local index.html to dev version..."
    $devIndex = @'
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#ff8fa3" />
    <meta name="description" content="计划通 —— 计划通了，事儿就顺了。让任务像翻一张卡片那样轻松。" />
    <title>计划通 · 计划通了，事儿就顺了</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
'@
    [System.IO.File]::WriteAllText("$ProjectRoot\index.html", $devIndex, [System.Text.UTF8Encoding]::new($false))
    Write-Host "    restore OK" -ForegroundColor Green

    Write-Host ""
    Write-Host "============================================" -ForegroundColor Cyan
    Write-Host "  Deploy SUCCESS!" -ForegroundColor Green
    Write-Host "  Live: https://hslzh.github.io/today-energy-card/" -ForegroundColor Yellow
    Write-Host "  (wait 1-2 min for GitHub Pages to build)" -ForegroundColor DarkGray
    Write-Host "============================================" -ForegroundColor Cyan
}
catch {
    Write-Host ""
    Write-Host "ERROR:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host ""
    Write-Host "Full error (screenshot and send to AI):" -ForegroundColor Yellow
    Write-Host $_ -ForegroundColor Red
    Write-Host ""
}
