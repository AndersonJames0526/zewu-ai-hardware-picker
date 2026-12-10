$ErrorActionPreference = "Continue"
Remove-Item -Force "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu\_push1.ps1","C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu\_push2.ps1","C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu\_push3.ps1","C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu\_push4.ps1","C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu\_gh2.ps1" -ErrorAction SilentlyContinue
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" add -A
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" -c core.quotepath=false commit -q -m "chore: remove local helper scripts" 2>$null
git -C "C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\zewu" push origin master:main 2>&1 | Select-Object -Last 2
"PUSH_EXIT=" + $LASTEXITCODE
Start-Sleep -Seconds 25
for ($i=0; $i -lt 10; $i++) {
  try { $r = Invoke-WebRequest -UseBasicParsing -Uri "https://andersonjames0526.github.io/zewu-ai-hardware-picker/" -TimeoutSec 15; "PAGES_STATUS=" + $r.StatusCode + " LEN=" + $r.Content.Length; break } catch { "WAIT_" + $i + " " + $_.Exception.Message; Start-Sleep -Seconds 12 }
}
"--- remote tree ---"
$lines = ("protocol=https" + "`n" + "host=github.com" + "`n" + "`n" | git credential fill)
$tok = ($lines | Where-Object { $_ -like "password=*" }) -replace "^password=", ""
$h = @{ Authorization = "token $tok"; "User-Agent" = "zewu-bot" }
$tree = Invoke-RestMethod -Uri "https://api.github.com/repos/AndersonJames0526/zewu-ai-hardware-picker/contents" -Headers $h -TimeoutSec 30
($tree | ForEach-Object { $_.name }) -join ", "