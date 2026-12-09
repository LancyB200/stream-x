# StreamX launcher
#   launcher.ps1             start StreamX and open it in your browser
#   launcher.ps1 -Stop       stop StreamX
#   launcher.ps1 -NoBrowser  start without opening the browser
#
# It makes sure MySQL (XAMPP) is running, builds the web app when the code
# has changed, and starts one server that hosts both the API and the app.
# Closing the StreamX window stops StreamX.

param(
    [switch]$Stop,
    [switch]$NoBrowser,
    [switch]$NoWait
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Root "backend"
$AppDir = Join-Path $Root "dist-app"
$LogDir = Join-Path $Root "logs"
$StateFile = Join-Path $LogDir "launcher-state.json"

try { $Host.UI.RawUI.WindowTitle = "StreamX" } catch { }


function Write-Step($text) { Write-Host "  > $text" -ForegroundColor Cyan }
function Write-Ok($text) { Write-Host "  OK $text" -ForegroundColor Green }
function Write-Warn($text) { Write-Host "  !  $text" -ForegroundColor Yellow }
function Write-Fail($text) { Write-Host "  X  $text" -ForegroundColor Red }


function Test-PortInUse([int]$Port) {
    return [bool](Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}


function Get-FreePort([int[]]$Candidates) {
    foreach ($p in $Candidates) {
        if (-not (Test-PortInUse $p)) { return $p }
    }
    return $null
}


# Only ever stops StreamX's own server (node running this project's server.js).
function Stop-StreamX {
    $serverJs = [Regex]::Escape((Join-Path $Backend "server.js"))
    $procs = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
        Where-Object { $_.CommandLine -and $_.CommandLine -match $serverJs })
    $count = 0
    foreach ($p in $procs) {
        try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop; $count++ } catch { }
    }
    if (Test-Path $StateFile) {
        try {
            $state = Get-Content $StateFile -Raw | ConvertFrom-Json
            # Wait for the old port to be released.
            $deadline = (Get-Date).AddSeconds(8)
            while ($count -gt 0 -and (Test-PortInUse ([int]$state.port)) -and (Get-Date) -lt $deadline) {
                Start-Sleep -Milliseconds 250
            }
        } catch { }
        Remove-Item $StateFile -ErrorAction SilentlyContinue
    }
    return $count
}


function Wait-Http([string]$Url, [int]$Seconds, $Process) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if ($Process -and $Process.HasExited) { return $false }
        try {
            $r = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
            if ($r.StatusCode -eq 200) { return $true }
        } catch { }
        Start-Sleep -Milliseconds 500
    }
    return $false
}


function Show-LogTail([string]$File) {
    if ((Test-Path $File) -and (Get-Item $File).Length -gt 0) {
        Write-Host ""
        Write-Host "  Last lines of $(Split-Path -Leaf $File):" -ForegroundColor DarkGray
        Get-Content $File -Tail 12 | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray }
    }
}


function Exit-WithPause([int]$Code) {
    if (-not $NoWait) {
        Write-Host ""
        Write-Host "  Press any key to close this window..." -ForegroundColor DarkGray
        try { [void][Console]::ReadKey($true) } catch { }
    }
    exit $Code
}


# The app needs rebuilding when any source file is newer than the last build.
function Test-BuildNeeded {
    $marker = Join-Path $AppDir "index.html"
    if (-not (Test-Path $marker)) { return $true }
    $built = (Get-Item $marker).LastWriteTimeUtc
    $sources = @(Get-ChildItem -Path (Join-Path $Root "src"), (Join-Path $Root "public") -Recurse -File -ErrorAction SilentlyContinue)
    $sources += @(Get-Item (Join-Path $Root "index.html"), (Join-Path $Root "vite.config.js"), (Join-Path $Root "package.json") -ErrorAction SilentlyContinue)
    foreach ($f in $sources) {
        if ($f.LastWriteTimeUtc -gt $built) { return $true }
    }
    return $false
}


Write-Host ""
Write-Host "  ===============================" -ForegroundColor Magenta
Write-Host "    StreamX - Live Streaming App" -ForegroundColor Magenta
Write-Host "  ===============================" -ForegroundColor Magenta
Write-Host ""


# ---------- STOP ----------

if ($Stop) {
    $count = Stop-StreamX
    if ($count -gt 0) { Write-Ok "StreamX stopped." }
    else { Write-Ok "StreamX was not running." }
    Exit-WithPause 0
}


# ---------- CHECKS ----------

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Fail "Node.js is not installed. Download it from https://nodejs.org and try again."
    Exit-WithPause 1
}

if (-not (Test-Path (Join-Path $Backend ".env"))) {
    Write-Fail "backend\.env is missing. Copy backend\.env.example to backend\.env and fill in your settings."
    Exit-WithPause 1
}

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

# Restart cleanly if StreamX is already running.
if ((Stop-StreamX) -gt 0) {
    Write-Step "Restarting StreamX..."
}


# ---------- MYSQL ----------

Write-Step "Checking MySQL..."

if (-not (Test-PortInUse 3306)) {
    $mysqld = "C:\xampp\mysql\bin\mysqld.exe"
    $myIni = "C:\xampp\mysql\bin\my.ini"
    if (Test-Path $mysqld) {
        Write-Step "Starting MySQL (XAMPP)..."
        Start-Process -FilePath $mysqld -ArgumentList "--defaults-file=`"$myIni`"", "--standalone" -WindowStyle Hidden
        $deadline = (Get-Date).AddSeconds(25)
        while (-not (Test-PortInUse 3306) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 500 }
    }
    if (-not (Test-PortInUse 3306)) {
        Write-Fail "MySQL is not running. Open the XAMPP Control Panel, start MySQL, then run StreamX again."
        Exit-WithPause 1
    }
}

Write-Ok "MySQL is running."


# ---------- DEPENDENCIES ----------

foreach ($dir in @($Root, $Backend)) {
    if (-not (Test-Path (Join-Path $dir "node_modules"))) {
        Write-Step "Installing packages in '$(Split-Path -Leaf $dir)' (first run only, may take a minute)..."
        Push-Location $dir
        try { & npm.cmd install --no-audit --no-fund 2>&1 | Out-Null } finally { Pop-Location }
        if (-not (Test-Path (Join-Path $dir "node_modules"))) {
            Write-Fail "Package installation failed. Run 'npm install' in $dir to see why."
            Exit-WithPause 1
        }
    }
}


# ---------- BUILD WEB APP ----------

if (Test-BuildNeeded) {
    Write-Step "Preparing the web app (only after code changes)..."
    $env:VITE_API_URL = "/"   # same server as the page
    $viteJs = Join-Path $Root "node_modules\vite\bin\vite.js"
    $buildLog = Join-Path $LogDir "build.log"
    Push-Location $Root
    try {
        & node $viteJs build --outDir $AppDir --emptyOutDir *> $buildLog
        $buildOk = ($LASTEXITCODE -eq 0)
    } finally { Pop-Location }
    Remove-Item Env:\VITE_API_URL -ErrorAction SilentlyContinue
    if (-not $buildOk -or -not (Test-Path (Join-Path $AppDir "index.html"))) {
        Write-Fail "Building the web app failed."
        Show-LogTail $buildLog
        Exit-WithPause 1
    }
    Write-Ok "Web app ready."
}


# ---------- START SERVER ----------
# Port 5000 is often used by other programs, so pick a free one.

$port = Get-FreePort @(5000, 5050, 5055, 5100, 5150, 5200)

if (-not $port) {
    Write-Fail "Could not find a free port for StreamX."
    Exit-WithPause 1
}

if ($port -ne 5000) { Write-Warn "Port 5000 is used by another program - using port $port instead." }

$env:PORT = "$port"
$env:CLIENT_DIST = $AppDir
$env:CLIENT_ORIGINS = "http://localhost:$port,http://127.0.0.1:$port"

$serverLog = Join-Path $LogDir "server.log"
$serverErr = Join-Path $LogDir "server-error.log"
$serverJs = Join-Path $Backend "server.js"

Write-Step "Starting StreamX server..."

# -NoNewWindow ties the server to this window: closing the window stops it.
$server = Start-Process -FilePath "node" -ArgumentList "`"$serverJs`"" -WorkingDirectory $Backend `
    -NoNewWindow -PassThru -RedirectStandardOutput $serverLog -RedirectStandardError $serverErr

if (-not (Wait-Http "http://localhost:$port/api/health" 45 $server)) {
    Write-Fail "StreamX could not start."
    Show-LogTail $serverLog
    Show-LogTail $serverErr
    Stop-StreamX | Out-Null
    Exit-WithPause 1
}

@{ pid = $server.Id; port = $port } | ConvertTo-Json | Set-Content -Path $StateFile -Encoding UTF8

$appUrl = "http://localhost:$port/"

Write-Ok "StreamX is running."

if (-not $NoBrowser) { Start-Process $appUrl }

Write-Host ""
$lanIp = $null
try {
    $lanIp = Get-NetIPConfiguration |
        Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" } |
        Select-Object -First 1 -ExpandProperty IPv4Address |
        Select-Object -First 1 -ExpandProperty IPAddress
} catch { }

Write-Host "  Open StreamX:  $appUrl" -ForegroundColor Green
if ($lanIp) {
    Write-Host "  Phone app:     http://${lanIp}:$port   (phone on the same Wi-Fi)" -ForegroundColor Green
}
Write-Host "  Logs:          $LogDir" -ForegroundColor DarkGray
Write-Host ""

if ($NoWait) { exit 0 }

Write-Host "  Keep this window open while you use StreamX." -ForegroundColor White
Write-Host "  Press O to open it in your browser again." -ForegroundColor White
Write-Host "  Press S (or close this window) to stop StreamX." -ForegroundColor White

while ($true) {
    if ($server.HasExited) {
        # Was it stopped/restarted by another StreamX launcher window?
        $others = @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
            Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -match 'launcher\.ps1' })
        if ($others.Count -gt 0) {
            if (@($others | Where-Object { $_.CommandLine -match '-Stop' }).Count -gt 0) {
                Write-Ok "StreamX was stopped from another window. This window will close."
            } else {
                Write-Ok "StreamX was restarted from another window. This window will close."
            }
            Start-Sleep -Seconds 3
            exit 0
        }
        Write-Fail "The StreamX server stopped."
        Show-LogTail $serverErr
        Exit-WithPause 1
    }
    if ([Console]::KeyAvailable) {
        $key = [Console]::ReadKey($true)
        if ($key.Key -eq "O") {
            Start-Process $appUrl
        }
        elseif ($key.Key -eq "S" -or $key.Key -eq "Q" -or $key.Key -eq "Escape") {
            Stop-StreamX | Out-Null
            Write-Ok "StreamX stopped. This window will close."
            Start-Sleep -Seconds 2
            exit 0
        }
    }
    Start-Sleep -Milliseconds 300
}
