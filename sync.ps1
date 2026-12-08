# 一键同步：扫描工具目录 → 生成清单 → 提交 → 推送到 GitHub
# 用法：双击 同步.cmd
$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
Set-Location -LiteralPath $Root
$Nl = [char]10

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "   数学教具工具站 · 一键同步到 GitHub" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# ---- 0) 环境检查 ----
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "[X] 没找到 git。请新开一个终端窗口，或重启电脑后再试。" -ForegroundColor Red
  if (-not $env:WB_NOPAUSE) { Read-Host "按回车关闭" }
  exit 1
}

# ---- 1) 重新生成清单 ----
Write-Host "[1/3] 重新扫描工具目录，生成清单..." -ForegroundColor Yellow
try {
  & (Join-Path $Root "gen-manifest.ps1")
} catch {
  Write-Host ("[X] 清单生成失败：" + $_.Exception.Message) -ForegroundColor Red
  Write-Host "    已中止，没有做任何提交，文件安全。" -ForegroundColor Red
  if (-not $env:WB_NOPAUSE) { Read-Host "按回车关闭" }
  exit 1
}
Write-Host ""

# ---- 2) 检查改动 ----
Write-Host "[2/3] 检查本地改动..." -ForegroundColor Yellow
git add -A | Out-Null
git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
  Write-Host "    没有需要同步的改动，仓库已是最新。" -ForegroundColor Green
  if (-not $env:WB_NOPAUSE) { Read-Host "按回车关闭" }
  exit 0
}
git status --short
Write-Host ""

# ---- 3) 提交并推送 ----
Write-Host "[3/3] 提交并推送..." -ForegroundColor Yellow
$stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
git commit -m "chore: sync local changes $stamp" | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host "[X] 提交失败，请看上面的报错。" -ForegroundColor Red
  if (-not $env:WB_NOPAUSE) { Read-Host "按回车关闭" }
  exit 1
}

git push
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "[X] 推送失败。最常见原因：代理没开。" -ForegroundColor Red
  Write-Host "    Clash 类工具需运行在 7890 端口，打开后重新双击本脚本即可。" -ForegroundColor Yellow
  if (-not $env:WB_NOPAUSE) { Read-Host "按回车关闭" }
  exit 1
}

Write-Host ""
Write-Host "✔ 推送成功。" -ForegroundColor Green
Write-Host "  1~2 分钟后访问 https://oopshz.github.io/mathtools/ 查看"
Write-Host "  页面没变化就用 Ctrl + F5 强制刷新"
if (-not $env:WB_NOPAUSE) { Read-Host "按回车关闭" }
