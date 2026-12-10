$ErrorActionPreference = "Stop"
Get-ChildItem "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出" -File -Filter "*.pdf" | ForEach-Object { "PDF: " + $_.Name + " " + $_.Length }
$pdf = Get-ChildItem "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\作品集-AI产品岗\02-输出" -File -Filter "*.pdf" | Where-Object { $_.Name -like "*v2*" -or $_.Name -like "*截图版*" } | Select-Object -First 1
if ($pdf) { Copy-Item -Force $pdf.FullName "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu\portfolio\zewu-portfolio.pdf"; "COPIED=" + $pdf.Name } else { "NO_V2_PDF" }
# ---- token from windows credential manager (not printed) ----
$lines = ("protocol=https" + "`n" + "host=github.com" + "`n" + "`n" | git credential fill)
$tok = ($lines | Where-Object { $_ -like "password=*" }) -replace "^password=", ""
$usr = ($lines | Where-Object { $_ -like "username=*" }) -replace "^username=", ""
"USER=" + $usr + " TOKEN_LEN=" + $tok.Length
$h = @{ Authorization = "token $tok"; "User-Agent" = "dsh-zewu"; Accept = "application/vnd.github+json" }
$me = Invoke-RestMethod -Uri "https://api.github.com/user" -Headers $h -TimeoutSec 20
"LOGIN=" + $me.login