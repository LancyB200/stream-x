# Starts the StreamX phone app for Expo Go and shows a QR code to scan.
# StreamX itself must be running (Desktop icon / Start StreamX.bat).

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Mobile = Join-Path $Root "mobile"
$StateFile = Join-Path $Root "logs\launcher-state.json"

try { $Host.UI.RawUI.WindowTitle = "StreamX - Phone app" } catch { }

function Write-Ok($t) { Write-Host "  OK $t" -ForegroundColor Green }
function Write-Warn($t) { Write-Host "  !  $t" -ForegroundColor Yellow }
function Write-Fail($t) { Write-Host "  X  $t" -ForegroundColor Red }

function Pause-Exit([int]$code) {
    Write-Host ""
    Write-Host "  Press any key to close this window..." -ForegroundColor DarkGray
    try { [void][Console]::ReadKey($true) } catch { }
    exit $code
}

Write-Host ""
Write-Host "  ======================================" -ForegroundColor Magenta
Write-Host "    StreamX phone app (Expo Go)" -ForegroundColor Magenta
Write-Host "  ======================================" -ForegroundColor Magenta
Write-Host ""

# 1. The PC's address on your Wi-Fi / network (the adapter with a gateway).
$ip = Get-NetIPConfiguration |
    Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" } |
    Select-Object -First 1 -ExpandProperty IPv4Address |
    Select-Object -First 1 -ExpandProperty IPAddress

if (-not $ip) {
    Write-Fail "This PC doesn't seem to be connected to a network. Connect to Wi-Fi and try again."
    Pause-Exit 1
}

# 2. StreamX server must be running.
$port = $null
if (Test-Path $StateFile) {
    try { $port = [int]((Get-Content $StateFile -Raw | ConvertFrom-Json).port) } catch { }
}
$running = $false
if ($port) {
    try { $running = ((Invoke-WebRequest "http://localhost:$port/api/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) } catch { }
}
if (-not $running) {
    Write-Fail "StreamX is not running. Start it first with the StreamX icon on your Desktop, then run this again."
    Pause-Exit 1
}

$serverUrl = "http://${ip}:$port"
Write-Ok "StreamX server: $serverUrl"

# 3. Packages (first run only).
if (-not (Test-Path (Join-Path $Mobile "node_modules"))) {
    Write-Host "  > Installing phone app packages (first run only, a few minutes)..." -ForegroundColor Cyan
    Push-Location $Mobile
    try { & npm.cmd install --no-audit --no-fund 2>&1 | Out-Null } finally { Pop-Location }
}

# 4. Make Expo advertise the Wi-Fi address (not a VMware/VirtualBox adapter)
#    and hand the StreamX address to the app.
$env:REACT_NATIVE_PACKAGER_HOSTNAME = $ip
$env:EXPO_PUBLIC_STREAMX_URL = $serverUrl

Write-Host ""
Write-Host "  On your iPhone:" -ForegroundColor White
Write-Host "    1. Join the same Wi-Fi as this PC." -ForegroundColor White
Write-Host "    2. Install 'Expo Go' from the App Store." -ForegroundColor White
Write-Host "    3. Scan the QR code below with the Camera app." -ForegroundColor White
Write-Host "    4. If asked, allow Expo Go to access devices on your local network." -ForegroundColor White
Write-Host "    5. In the app, connect to:  $serverUrl" -ForegroundColor Green
Write-Host ""
Write-Host "  Keep this window open while using the app. Press Ctrl+C to stop." -ForegroundColor DarkGray
Write-Host ""

Push-Location $Mobile
try {
    & npx.cmd expo start --lan --clear
} finally {
    Pop-Location
}
