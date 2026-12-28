# Builds Agent Bots if needed, starts it and opens the page.
# Exit codes: 0 ready, 1 failed, 3 Rust or its GNU toolchain is missing.
param([int]$Port = 8799, [switch]$NoOpen, [switch]$BuildOnly, [switch]$Stop)

$app = $PSScriptRoot
$exe = Join-Path $app 'target\release\agent-bots.exe'
$url = "http://127.0.0.1:$Port/"
$toolchain = 'stable-x86_64-pc-windows-gnu'

function Test-Page {
    try { (Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 2).Content -match '<title>Agent Bots' } catch { $false }
}

if ($Stop) {
    # Chat windows opened from the page are the same program; leave those alone.
    $running = @(Get-CimInstance Win32_Process -Filter "Name='agent-bots.exe'" |
        Where-Object { $_.ExecutablePath -eq $exe -and $_.CommandLine -notlike '*--run-in-window*' })
    foreach ($p in $running) { Stop-Process -Id $p.ProcessId -Force }
    Write-Output $(if ($running) { 'Agent Bots is closed.' } else { 'Agent Bots was not running.' })
    exit 0
}

if (-not $BuildOnly -and (Test-Page)) {
    Write-Output "Agent Bots is already open at $url"
    if (-not $NoOpen) { Start-Process $url }
    exit 0
}

$sources = Get-ChildItem (Join-Path $app 'src'), (Join-Path $app 'web'), (Join-Path $app 'Cargo.toml') -Recurse -File
$newest = ($sources | Measure-Object LastWriteTimeUtc -Maximum).Maximum
if (-not (Test-Path $exe) -or (Get-Item $exe).LastWriteTimeUtc -lt $newest) {
    if (-not (Get-Command rustup -ErrorAction SilentlyContinue)) {
        Write-Output 'Rust is needed to build Agent Bots. Install it from https://rustup.rs and open a new terminal.'
        exit 3
    }
    if (-not (@(rustup toolchain list) -match "^$toolchain")) {
        Write-Output "One more Rust part is needed. Run: rustup toolchain install $toolchain --profile minimal"
        exit 3
    }
    Write-Output 'Building Agent Bots. The first time takes a minute or two.'
    Push-Location $app
    try { cargo "+$toolchain" build --release --locked --quiet; $code = $LASTEXITCODE } finally { Pop-Location }
    if ($code -ne 0) {
        Write-Output 'The build failed. If Agent Bots is open, close it with -Stop and try again.'
        exit 1
    }
}
if ($BuildOnly) { Write-Output "Built: $exe"; exit 0 }

$started = Start-Process $exe -ArgumentList '--port', $Port, '--no-open' -WorkingDirectory $HOME -WindowStyle Minimized -PassThru
for ($i = 0; $i -lt 40 -and -not $started.HasExited; $i++) {
    if (Test-Page) {
        Write-Output "Agent Bots is open at $url"
        if (-not $NoOpen) { Start-Process $url }
        exit 0
    }
    Start-Sleep -Milliseconds 250
}
Write-Output "Agent Bots did not start. Port $Port may be in use; try -Port 8800."
exit 1
