# WIN-1 · Dựng thư mục Super POS cho Windows (đợt 1: zip chạy thử · đợt 2: + WinSW, rclone, sao lưu, quản lý). Chạy trên Windows 10/11 64-bit có Node 22:
#   powershell -ExecutionPolicy Bypass -File deploy\windows\build.ps1 [-Out C:\spos-out]
# Kết quả: <Out>\SuperPOS\ (python, pgsql, caddy, rclone, winsw.exe, agent, app\backend, app\web, spos_win.py, backup.py, quanly.py, agent_win.py, …) + <Out>\SuperPOS-win.zip
# File tải về giữ ở <Out>\dl (chạy lại không tải lại). In SHA256 từng file để ghim ở đợt 3.
param(
  [string]$Out = "$PSScriptRoot\..\..\out-win",
  [string]$PyVer = "3.13.17",     # 3.13 (Docker dùng 3.12): trên Windows, giờ của 3.12 chỉ chính xác ~15 ms → phiếu tạo sát nhau trùng giờ, đảo thứ tự; 3.13 chính xác tới µs như Linux
  [string]$PgVer = "16.16-1",     # cùng dòng 16 với ảnh Docker postgres:16-alpine → file sao lưu dùng chung
  [string]$CaddyVer = "2.11.9",
  [string]$RcloneVer = "1.68.2",  # cùng bản với container cloud (rclone/rclone:1.68.2)
  [string]$WinswVer = "2.12.0",   # bản NET461: 650 KB, .NET 4.8 có sẵn trên Windows 10/11
  [string]$Ver = (Get-Date -Format "yyyy.MM.dd.HHmm"),   # số phiên bản bộ cài (tên file SuperPOS-Setup-<Ver>.exe)
  [switch]$NoZip,
  [switch]$NoSetup
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"   # Invoke-WebRequest nhanh hơn nhiều khi tắt thanh tiến độ
$Repo = (Resolve-Path "$PSScriptRoot\..\..").Path
New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
$Dst = Join-Path $Out "SuperPOS"
$Dl = Join-Path $Out "dl"
$Tar = "$env:SystemRoot\System32\tar.exe"   # bsdtar của Windows: giải nén zip nhanh hơn Expand-Archive
if (Test-Path $Dst) { Remove-Item -Recurse -Force $Dst }
New-Item -ItemType Directory -Force $Dst, $Dl, "$Dst\app" | Out-Null

function Get-File([string]$Url, [string]$Name) {
  $p = Join-Path $Dl $Name
  if (-not (Test-Path $p)) { Write-Host "tải $Url"; Invoke-WebRequest $Url -OutFile "$p.part"; Move-Item "$p.part" $p }
  Write-Host ("SHA256 {0} {1}" -f (Get-FileHash $p -Algorithm SHA256).Hash, $Name)
  return $p
}
function Unzip([string]$Zip, [string]$To) {
  if (Test-Path $To) { Remove-Item -Recurse -Force $To }
  New-Item -ItemType Directory -Force $To | Out-Null
  & $Tar -xf $Zip -C $To
  if ($LASTEXITCODE -ne 0) { throw "giải nén lỗi: $Zip" }
}

# 1 · Python (gói nuget "python" = Python đầy đủ không cần trình cài, có pip) + thư viện backend
$py = Get-File "https://api.nuget.org/v3-flatcontainer/python/$PyVer/python.$PyVer.nupkg" "python-$PyVer.zip"
Unzip $py "$Dl\py"
Move-Item "$Dl\py\tools" "$Dst\python"
$Python = "$Dst\python\python.exe"
& $Python -m ensurepip
& $Python -m pip install -q --no-warn-script-location --disable-pip-version-check -r "$Repo\backend\requirements.txt"
if ($LASTEXITCODE -ne 0) { throw "pip install lỗi" }
# chỉ bản Windows: segno vẽ mã QR cho trang "Đã cài xong" (thuần Python, ~100 KB)
& $Python -m pip install -q --no-warn-script-location --disable-pip-version-check "segno==1.6.6"
if ($LASTEXITCODE -ne 0) { throw "pip install segno lỗi" }

# 2 · PostgreSQL (chỉ bin, lib, share; bỏ pgAdmin, tài liệu) + thư viện VC++ chép từ Python (postgres.exe cần VCRUNTIME140.dll)
$pg = Get-File "https://get.enterprisedb.com/postgresql/postgresql-$PgVer-windows-x64-binaries.zip" "pg-$PgVer.zip"
Unzip $pg "$Dl\pg"
New-Item -ItemType Directory -Force "$Dst\pgsql" | Out-Null
foreach ($d in "bin", "lib", "share") { Move-Item "$Dl\pg\pgsql\$d" "$Dst\pgsql\$d" }
Remove-Item -Recurse -Force "$Dst\pgsql\bin\pgAdmin*", "$Dst\pgsql\bin\stackbuilder*" -ErrorAction SilentlyContinue
Get-ChildItem "$Dst\python\vcruntime140*.dll" | ForEach-Object {
  if (-not (Test-Path "$Dst\pgsql\bin\$($_.Name)")) { Copy-Item $_.FullName "$Dst\pgsql\bin\" }
}

# 3 · Caddy
$cz = Get-File "https://github.com/caddyserver/caddy/releases/download/v$CaddyVer/caddy_${CaddyVer}_windows_amd64.zip" "caddy-$CaddyVer.zip"
Unzip $cz "$Dl\caddy"
New-Item -ItemType Directory -Force "$Dst\caddy" | Out-Null
Move-Item "$Dl\caddy\caddy.exe" "$Dst\caddy\caddy.exe"

# 3b · rclone (Google Drive, GD-1) + WinSW (dịch vụ Windows)
$rz = Get-File "https://github.com/rclone/rclone/releases/download/v$RcloneVer/rclone-v$RcloneVer-windows-amd64.zip" "rclone-$RcloneVer.zip"
Unzip $rz "$Dl\rclone"
New-Item -ItemType Directory -Force "$Dst\rclone" | Out-Null
Move-Item "$Dl\rclone\rclone-v$RcloneVer-windows-amd64\rclone.exe" "$Dst\rclone\rclone.exe"
$ws = Get-File "https://github.com/winsw/winsw/releases/download/v$WinswVer/WinSW.NET461.exe" "winsw-$WinswVer.exe"
Copy-Item $ws "$Dst\winsw.exe"

# 3c · Print Agent (đợt 3b): playwright + pillow + pywin32 vào chung Python nhúng; Chromium bản headless shell (đủ để Agent dựng trang in,
#      nhỏ hơn Chromium đầy đủ) vào agent\ms-playwright: agent_win.py đặt PLAYWRIGHT_BROWSERS_PATH tới đó
& $Python -m pip install -q --no-warn-script-location --disable-pip-version-check -r "$Repo\agent\requirements.txt"
if ($LASTEXITCODE -ne 0) { throw "pip install thư viện Print Agent lỗi" }
New-Item -ItemType Directory -Force "$Dst\agent" | Out-Null
Copy-Item "$Repo\agent\spos_agent.py" "$Dst\agent\spos_agent.py"
$env:PLAYWRIGHT_BROWSERS_PATH = "$Dst\agent\ms-playwright"
try {
  & $Python -m playwright install --only-shell chromium
  if ($LASTEXITCODE -ne 0) { throw "tải Chromium cho Print Agent lỗi" }
} finally { Remove-Item Env:PLAYWRIGHT_BROWSERS_PATH }
& $Python -c "import playwright, PIL, win32print; from importlib.metadata import version as v; print('Print Agent: playwright', v('playwright'), '· pillow', v('pillow'), '· pywin32', v('pywin32'))"
if ($LASTEXITCODE -ne 0) { throw "thư viện Print Agent không nạp được" }

# 4 · Giao diện (bản thật, không VITE_MOCK)
Push-Location "$Repo\frontend"
try {
  if (-not (Test-Path node_modules)) { npm ci --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw "npm ci lỗi" } }
  npm run build; if ($LASTEXITCODE -ne 0) { throw "npm run build lỗi" }
} finally { Pop-Location }
Copy-Item -Recurse "$Repo\frontend\dist" "$Dst\app\web"

# 5 · Mã backend (bỏ kiểm thử, CSDL thử, ảnh, bộ đệm)
& $Python -c "import shutil,sys; shutil.copytree(sys.argv[1], sys.argv[2], ignore=shutil.ignore_patterns('__pycache__', 'test_*.py', 'conftest.py', 'settings_test.py', 'pytest.ini', 'requirements-dev.txt', 'ruff.toml', '*.sqlite3', 'media', '.pytest_cache', '.ruff_cache'))" "$Repo\backend" "$Dst\app\backend"
if ($LASTEXITCODE -ne 0) { throw "chép backend lỗi" }

# 6 · Tệp chạy
foreach ($f in "spos_win.py", "backup.py", "quanly.py", "agent_win.py", "Caddyfile", "chung-chi.html", "chay-thu.bat", "quanly.bat") { Copy-Item "$PSScriptRoot\$f" "$Dst\$f" }
"$Ver" | Set-Content -Encoding ascii "$Dst\VERSION"

$mb = [math]::Round(((Get-ChildItem -Recurse $Dst | Measure-Object Length -Sum).Sum) / 1MB)
Write-Host "XONG: $Dst ($mb MB)"
if (-not $NoZip) {
  $zip = Join-Path $Out "SuperPOS-win.zip"
  if (Test-Path $zip) { Remove-Item $zip }
  & $Tar -a -c -f $zip -C $Out SuperPOS
  if ($LASTEXITCODE -ne 0) { throw "nén zip lỗi" }
  Write-Host ("ZIP: $zip ({0} MB)" -f [math]::Round((Get-Item $zip).Length / 1MB))
}

# 7 · Bộ cài SuperPOS-Setup-<Ver>.exe (Inno Setup 6: máy GitHub có sẵn; máy khác cài từ jrsoftware.org)
if (-not $NoSetup) {
  $iscc = @("${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 6\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $iscc) { throw "Chưa có Inno Setup 6 (ISCC.exe): cài từ https://jrsoftware.org/isdl.php hoặc chạy với -NoSetup" }
  $o = & $iscc /Q "/DSposSrc=$Dst" "/DSposOut=$Out" "/DSposVer=$Ver" "$PSScriptRoot\SuperPOS.iss" 2>&1 | Out-String
  Write-Host $o
  if ($LASTEXITCODE -ne 0) { throw "ISCC lỗi: $($o.Trim())" }
  $exe = Join-Path $Out "SuperPOS-Setup-$Ver.exe"
  Write-Host ("SETUP: $exe ({0} MB)" -f [math]::Round((Get-Item $exe).Length / 1MB))
}
