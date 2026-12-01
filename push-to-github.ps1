# 一键推送到 GitHub
# 在 PowerShell 里执行：.\push-to-github.ps1

$ErrorActionPreference = "Continue"

Write-Host "========== 今日能量卡 · Push 到 GitHub ==========" -ForegroundColor Cyan

# 切换到脚本所在目录
Set-Location $PSScriptRoot

Write-Host "当前目录: $(Get-Location)" -ForegroundColor Gray

# 检查是否是 git 仓库
if (-not (Test-Path ".git")) {
    Write-Host "❌ 这里不是 git 仓库！" -ForegroundColor Red
    Read-Host "按回车退出"
    exit 1
}

Write-Host ""
Write-Host "📦 当前状态:" -ForegroundColor Yellow
git status --short
Write-Host ""
git log --oneline -1

Write-Host ""
Write-Host "🚀 开始 push..." -ForegroundColor Green

git push -u origin main --force 2>&1

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "✅ Push 成功！去这里看：" -ForegroundColor Green
    Write-Host "   https://github.com/HSlzh/today-energy-card" -ForegroundColor Cyan
} else {
    Write-Host ""
    Write-Host "❌ Push 失败，错误码: $LASTEXITCODE" -ForegroundColor Red
    Write-Host ""
    Write-Host "可能的原因：" -ForegroundColor Yellow
    Write-Host "  1. 还没完成 GitHub Device Code 授权"
    Write-Host "  2. 网络问题（试试手机热点）"
    Write-Host "  3. 凭证过期了，重新跑: git credential-manager github login"
}

Write-Host ""
Read-Host "按回车退出"
