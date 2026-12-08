# 扫描本站目录，重新生成 tools.json 清单（纯 PowerShell，无需 Node）
# 用法：双击 同步.cmd（推荐），或在本目录执行 powershell -ExecutionPolicy Bypass -File gen-manifest.ps1
$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$OutFile = Join-Path $Root "tools.json"
$nl = [char]10
$SkipDir = @("node_modules","dist","build",".git",".github","assets","img","images","css","js","icon")

function Esc-Json([string]$s) {
  if ($null -eq $s) { return "" }
  $s = $s.Replace("\", "\\").Replace('"', '\"')
  $s = $s.Replace([string][char]13, "\r").Replace([string][char]10, "\n").Replace([string][char]9, "\t")
  return $s
}

function Get-HtmlTitle([string]$path) {
  try {
    $s = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)
    $m = [regex]::Match($s, "(?is)<title>(.*?)</title>")
    if ($m.Success) { return $m.Groups[1].Value.Trim() }
  } catch { }
  return ""
}

function Get-ToolName([string]$dirPath) {
  $cfg = Join-Path $dirPath "js\config.js"
  if (Test-Path -LiteralPath $cfg) {
    $s = [System.IO.File]::ReadAllText($cfg, [System.Text.Encoding]::UTF8)
    $m = [regex]::Match($s, 'toolName\s*:\s*["'']([^"'']+)["'']')
    if ($m.Success) { return $m.Groups[1].Value.Trim() }
  }
  return ""
}

# ---- 读取旧清单（保留手改过的 name/desc/tags/icon 与顺序）----
$oldTitle = "我的工具箱"; $oldDesc = ""; $oldLink = "relative"
$oldOrder = New-Object System.Collections.ArrayList
$oldByUrl = @{}
if (Test-Path -LiteralPath $OutFile) {
  try {
    $old = [System.IO.File]::ReadAllText($OutFile, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
    if ($old.title) { $oldTitle = $old.title }
    if ($null -ne $old.description) { $oldDesc = $old.description }
    if ($old.linkBase) { $oldLink = $old.linkBase }
    foreach ($t in $old.tools) { [void]$oldOrder.Add($t.url); $oldByUrl[$t.url] = $t }
  } catch { }
}

$found = New-Object System.Collections.ArrayList
$seenHash = @{}
$dups = New-Object System.Collections.ArrayList

# ---- 1) 文件夹工具（index.html 是共用模板，绝不去重）----
foreach ($d in Get-ChildItem -LiteralPath $Root -Directory) {
  if ($d.Name.StartsWith(".")) { continue }
  if ($SkipDir -contains $d.Name) { continue }
  $idx = Join-Path $d.FullName "index.html"
  if (-not (Test-Path -LiteralPath $idx)) { continue }

  $cfgName = Get-ToolName $d.FullName
  $name = $cfgName
  if (-not $name -or ($d.Name.Length -gt $name.Length -and $d.Name.Contains($name))) { $name = $d.Name }

  $url = $d.Name + "/index.html"
  $prev = $oldByUrl[$url]

  $fName = $name
  if ($prev -and $prev.name) { $fName = $prev.name }
  $fDesc = Get-HtmlTitle $idx
  if ($prev -and $prev.desc) { $fDesc = $prev.desc }
  $fTags = @("未分类")
  if ($prev -and $prev.tags) { $fTags = @($prev.tags) }
  $fIcon = "🧰"
  if ($prev -and $prev.icon) { $fIcon = $prev.icon }

  [void]$found.Add([ordered]@{ name = $fName; desc = $fDesc; url = $url; tags = $fTags; icon = $fIcon; kind = "app" })
}

# ---- 2) 根目录单文件工具（按内容去重）----
foreach ($f in Get-ChildItem -LiteralPath $Root -File) {
  if ($f.Extension -notmatch '^\.html?$') { continue }
  # 站点自身的页面不算工具
  if (@("index.html","admin.html") -contains $f.Name.ToLower()) { continue }

  $hash = (Get-FileHash -LiteralPath $f.FullName -Algorithm MD5).Hash
  if ($seenHash.ContainsKey($hash)) {
    [void]$dups.Add(@{ drop = $f.Name; keep = $seenHash[$hash] })
    continue
  }
  $seenHash[$hash] = $f.Name

  $base = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
  $prev = $oldByUrl[$f.Name]
  $title = Get-HtmlTitle $f.FullName

  $fName = $base
  if ($prev -and $prev.name) { $fName = $prev.name }
  $fDesc = ""
  if ($title -and $title -ne $base) { $fDesc = $title }
  if ($prev -and $prev.desc) { $fDesc = $prev.desc }
  $fTags = @("未分类")
  if ($prev -and $prev.tags) { $fTags = @($prev.tags) }
  $fIcon = "🧰"
  if ($prev -and $prev.icon) { $fIcon = $prev.icon }

  [void]$found.Add([ordered]@{ name = $fName; desc = $fDesc; url = $f.Name; tags = $fTags; icon = $fIcon; kind = "single" })
}

# ---- 3) 输出顺序：沿用旧顺序，新工具追加在后 ----
$byUrl = @{}
foreach ($e in $found) { $byUrl[$e.url] = $e }
$final = New-Object System.Collections.ArrayList
foreach ($u in $oldOrder) { if ($byUrl.ContainsKey($u)) { [void]$final.Add($byUrl[$u]); $byUrl.Remove($u) } }
foreach ($e in $found) { if ($byUrl.ContainsKey($e.url)) { [void]$final.Add($e); $byUrl.Remove($e.url) } }

# ---- 4) 手写 JSON（2 空格缩进 + LF，避免 PowerShell 把中文转成 \uXXXX）----
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append("{" + $nl)
[void]$sb.Append('  "title": "' + (Esc-Json $oldTitle) + '",' + $nl)
[void]$sb.Append('  "description": "' + (Esc-Json $oldDesc) + '",' + $nl)
[void]$sb.Append('  "linkBase": "' + (Esc-Json $oldLink) + '",' + $nl)
[void]$sb.Append('  "tools": [' + $nl)
for ($i = 0; $i -lt $final.Count; $i++) {
  $e = $final[$i]
  [void]$sb.Append("    {" + $nl)
  [void]$sb.Append('      "name": "' + (Esc-Json $e.name) + '",' + $nl)
  [void]$sb.Append('      "desc": "' + (Esc-Json $e.desc) + '",' + $nl)
  [void]$sb.Append('      "url": "' + (Esc-Json $e.url) + '",' + $nl)
  if ($e.tags.Count -eq 0) {
    [void]$sb.Append('      "tags": [],' + $nl)
  } else {
    [void]$sb.Append('      "tags": [' + $nl)
    for ($j = 0; $j -lt $e.tags.Count; $j++) {
      $comma = ""
      if ($j -lt $e.tags.Count - 1) { $comma = "," }
      [void]$sb.Append('        "' + (Esc-Json $e.tags[$j]) + '"' + $comma + $nl)
    }
    [void]$sb.Append('      ],' + $nl)
  }
  [void]$sb.Append('      "icon": "' + (Esc-Json $e.icon) + '",' + $nl)
  [void]$sb.Append('      "kind": "' + (Esc-Json $e.kind) + '"' + $nl)
  $tail = ""
  if ($i -lt $final.Count - 1) { $tail = "," }
  [void]$sb.Append("    }" + $tail + $nl)
}
[void]$sb.Append("  ]" + $nl)
[void]$sb.Append("}" + $nl)

$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($OutFile, $sb.ToString(), $utf8)

$apps = @($final | Where-Object { $_.kind -eq "app" }).Count
Write-Host ("tools.json 已更新：" + $final.Count + " 个工具（合集 " + $apps + " / 单文件 " + ($final.Count - $apps) + "）") -ForegroundColor Green
if ($dups.Count -gt 0) {
  Write-Host "内容重复已跳过（可删除多余的那份）：" -ForegroundColor Yellow
  foreach ($d in $dups) { Write-Host ("   " + $d.drop + "  ==  " + $d.keep) -ForegroundColor Yellow }
}
$noDesc = @($final | Where-Object { -not $_.desc })
if ($noDesc.Count -gt 0) {
  Write-Host ("注意：" + $noDesc.Count + " 个工具缺描述，可在 tools.json 里补 desc") -ForegroundColor Yellow
}
