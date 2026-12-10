$ErrorActionPreference = "Stop"
# 1) 从 deck19.html 重新打印作品集 PDF（含内联真实截图）
$u = ([System.Uri]::new("C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出\deck19.html")).AbsoluteUri
Remove-Item -Force "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出\pfolio.pdf" -ErrorAction SilentlyContinue
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --disable-gpu --no-first-run --no-pdf-header-footer --print-to-pdf="C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出\pfolio.pdf" --user-data-dir="C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出\prof_re" $u 2>&1 | Out-Null
if (-not (Test-Path "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出\pfolio.pdf")) { throw "pdf print failed" }
"PDF=" + (Get-Item "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出\pfolio.pdf").Length
Copy-Item -Force "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出\pfolio.pdf" "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu\portfolio\zewu-portfolio.pdf"
Copy-Item -Force "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出\pfolio.pdf" "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出\黄钧蔚-AI产品岗-作品集-择物-2026.12.pdf"
# 2) 提交
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" add -A
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" -c core.quotepath=false commit -q -m "docs: add 15-page portfolio PDF (real UI screenshots)" 2>$null
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" log --oneline -2
# 3) 创建 GitHub 仓库
$lines = ("protocol=https" + "`n" + "host=github.com" + "`n" + "`n" | git credential fill)
$tok = ($lines | Where-Object { $_ -like "password=*" }) -replace "^password=", ""
$usr = ($lines | Where-Object { $_ -like "username=*" }) -replace "^username=", ""
$h = @{ Authorization = "token $tok"; "User-Agent" = "zewu-bot"; Accept = "application/vnd.github+json" }
$body = @{ name = "zewu-ai-hardware-picker"; description = "择物 ZEWU · 会先问清再推荐的 AI 硬件选品智能体（四类决策 / 硬约束过滤 / 可溯源理由 / 71 条回归门槛）"; private = $false; has_issues = $true; homepage = "" } | ConvertTo-Json
try { $repo = Invoke-RestMethod -Method Post -Uri "https://api.github.com/user/repos" -Headers $h -Body $body -TimeoutSec 30; "CREATED=" + $repo.full_name } catch { "CREATE_MSG=" + $_.Exception.Message }
# 4) 推送
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" remote remove origin 2>$null
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" remote add origin ("https://github.com/" + $usr + "/zewu-ai-hardware-picker.git")
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" push -u origin master:main 2>&1 | Select-Object -Last 3
"PUSH_EXIT=" + $LASTEXITCODE