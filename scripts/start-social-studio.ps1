param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$runDir = Join-Path $root '.studio-run'
$logDir = Join-Path $runDir 'logs'
New-Item -ItemType Directory -Force -Path $runDir, $logDir | Out-Null

$nodeDir = Join-Path $root '.tools\node-v22.23.4-win-x64'
if (Test-Path $nodeDir) { $env:Path = "$nodeDir;$env:Path" }
$pnpm = (Get-Command pnpm.cmd -ErrorAction Stop).Source

Write-Host 'Starting PostgreSQL, Redis and Temporal containers...'
docker compose -f (Join-Path $root 'docker-compose.dev.yaml') up -d postiz-postgres postiz-redis temporal | Out-Host

function Start-StudioProcess($name, $filter, $port) {
  $pidFile = Join-Path $runDir "$name.pid"
  if ((Test-Path $pidFile) -and (Get-Process -Id ([int](Get-Content $pidFile)) -ErrorAction SilentlyContinue)) {
    Write-Host "$name already running"
    return
  }
  $out = Join-Path $logDir "$name.out.log"
  $err = Join-Path $logDir "$name.err.log"
  $process = Start-Process -FilePath $pnpm `
    -ArgumentList @('--filter', $filter, 'run', 'start') `
    -WorkingDirectory $root `
    -WindowStyle Hidden `
    -RedirectStandardOutput $out `
    -RedirectStandardError $err `
    -PassThru
  Set-Content -Path $pidFile -Value $process.Id
  Write-Host "$name started (pid $($process.Id), port $port)"
}

Start-StudioProcess 'backend' './apps/backend' 3100
Start-StudioProcess 'orchestrator' './apps/orchestrator' 3002
Start-StudioProcess 'frontend' './apps/frontend' 4200

Write-Host ''
Write-Host 'Social Studio starting. Useful URLs:'
Write-Host '  Dashboard:     http://localhost:4200/social-studio'
Write-Host '  Backend API:   http://localhost:3100'
Write-Host '  Orchestrator:  http://localhost:3002/health/status'
Write-Host 'Logs are in .studio-run/logs. Use scripts/stop-social-studio.ps1 to stop.'
