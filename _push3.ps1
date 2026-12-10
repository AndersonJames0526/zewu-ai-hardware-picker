$ErrorActionPreference = "Stop"
$pdf = Get-ChildItem "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出" -File -Filter "*.pdf" | Sort-Object Length -Descending | Select-Object -First 1
if ($pdf) { Copy-Item -Force $pdf.FullName "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu\portfolio\zewu-portfolio.pdf"; "PORTFOLIO=" + $pdf.Name + " " + $pdf.Length } else { "NO_PDF" }
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" add -A
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" -c core.quotepath=false commit -q -m "docs: add portfolio PDF" 2>$null
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" log --oneline -3
"FILES=" + (Get-ChildItem "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" -Recurse -File | Where-Object { $_.FullName -notlike "*\.git\*" } | Measure-Object).Count
$lines = ("protocol=https" + "`n" + "host=github.com" + "`n" + "`n" | git credential fill)
$tok = ($lines | Where-Object { $_ -like "password=*" }) -replace "^password=", ""
$usr = ($lines | Where-Object { $_ -like "username=*" }) -replace "^username=", ""
$h = @{ Authorization = "token $tok"; "User-Agent" = "zewu-bot"; Accept = "application/vnd.github+json" }
$body = @{ name = "zewu-ai-hardware-picker"; description = "择物 ZEWU · 会先问清再推荐的 AI 硬件选品智能体（四类决策 / 硬约束过滤 / 可溯源理由 / 71 条回归门槛）"; private = $false; has_issues = $true } | ConvertTo-Json
try { $repo = Invoke-RestMethod -Method Post -Uri "https://api.github.com/user/repos" -Headers $h -Body $body -TimeoutSec 30; "CREATED=" + $repo.full_name + " URL=" + $repo.html_url } catch { "CREATE_MSG=" + $_.Exception.Message }
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" remote remove origin 2>$null
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" remote add origin ("https://github.com/" + $usr + "/zewu-ai-hardware-picker.git")
$push = git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" push -u origin master:main 2>&1
"PUSH:"; $push | Select-Object -Last 4
"PUSH_EXIT=" + $LASTEXITCODE