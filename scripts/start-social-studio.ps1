param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$runDir = Join-Path $root '.studio-run'
$logDir = Join-Path $runDir 'logs'
New-Item -ItemType Directory -Force -Path $runDir, $logDir | Out-Null

$nodeDir = Join-Path $root '.tools\node-v22.23.4-win-x64'
if (Test-Path $nodeDir) { $env:Path = "$nodeDir;$env:Path" }
$pnpm = (Get-Command pnpm.cmd -ErrorAction Stop).Source

function Get-DotEnvValue($name, $default) {
  $envFile = Join-Path $root '.env'
  if (Test-Path $envFile) {
    $pattern = '^' + [regex]::Escape($name) + '='
    $line = Get-Content $envFile | Where-Object { $_ -match $pattern } | Select-Object -First 1
    if ($line) {
      return (($line -replace '^[^=]+=', '') -replace '^"', '' -replace '"$', '')
    }
  }
  return $default
}

$backendPort = [int](Get-DotEnvValue 'PORT' '3100')
$backendUrl = Get-DotEnvValue 'NEXT_PUBLIC_BACKEND_URL' "http://localhost:$backendPort"
try { $backendPort = ([uri]$backendUrl).Port } catch {}
$orchestratorPort = [int](Get-DotEnvValue 'ORCHESTRATOR_PORT' '3002')

function Get-PortOwner($port) {
  $connection = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if ($connection) { return [int]$connection.OwningProcess }
  return 0
}

Write-Host 'Starting PostgreSQL, Redis and Temporal containers...'
$dockerDesktop = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe'
$daemonReady = $false
try {
  docker info 2>$null | Out-Null
  if ($LASTEXITCODE -eq 0) { $daemonReady = $true }
} catch {}
if (-not $daemonReady -and (Test-Path $dockerDesktop)) {
  Write-Host 'Docker Desktop is not running, launching it...'
  Start-Process -FilePath $dockerDesktop -WindowStyle Hidden
  $deadline = (Get-Date).AddMinutes(3)
  while ((Get-Date) -lt $deadline -and -not $daemonReady) {
    Start-Sleep -Seconds 5
    docker info 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $daemonReady = $true }
  }
}
if (-not $daemonReady) {
  Write-Host 'ERROR: Docker daemon is not available. Start Docker Desktop manually and retry.'
  exit 1
}
docker compose -f (Join-Path $root 'docker-compose.dev.yaml') up -d postiz-postgres postiz-redis temporal | Out-Host

function Start-StudioProcess($name, $filter, $port) {
  $pidFile = Join-Path $runDir "$name.pid"
  $existingPid = Get-PortOwner $port
  if ($existingPid) {
    Set-Content -Path $pidFile -Value $existingPid
    Write-Host "$name already running (pid $existingPid, port $port)"
    return
  }

  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  $out = Join-Path $logDir "$name.out.log"
  $err = Join-Path $logDir "$name.err.log"
  $process = Start-Process -FilePath $pnpm `
    -ArgumentList @('--filter', $filter, 'run', 'start') `
    -WorkingDirectory $root `
    -WindowStyle Hidden `
    -RedirectStandardOutput $out `
    -RedirectStandardError $err `
    -PassThru
  Write-Host "$name launcher started (pid $($process.Id), waiting for port $port)"
}

function Wait-StudioProcess($name, $port) {
  $pidFile = Join-Path $runDir "$name.pid"
  $deadline = (Get-Date).AddSeconds(300)
  while ((Get-Date) -lt $deadline) {
    $ownerPid = Get-PortOwner $port
    if ($ownerPid) {
      Set-Content -Path $pidFile -Value $ownerPid
      Write-Host "$name ready (pid $ownerPid, port $port)"
      return $true
    }
    Start-Sleep -Seconds 2
  }

  Write-Host "$name did not open port $port within 300 seconds. Check .studio-run/logs/$name.err.log"
  return $false
}

function Start-PublicMediaServer($port) {
  $name = 'public-media'
  $pidFile = Join-Path $runDir "$name.pid"
  $existingPid = Get-PortOwner $port
  if ($existingPid) {
    Set-Content -Path $pidFile -Value $existingPid
    Write-Host "$name already running (pid $existingPid, port $port)"
    return
  }

  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  $out = Join-Path $logDir "$name.out.log"
  $err = Join-Path $logDir "$name.err.log"
  $node = (Get-Command node.exe -ErrorAction Stop).Source
  $script = Join-Path $root 'scripts\serve-public-uploads.js'
  $process = Start-Process -FilePath $node `
    -ArgumentList @($script) `
    -WorkingDirectory $root `
    -WindowStyle Hidden `
    -RedirectStandardOutput $out `
    -RedirectStandardError $err `
    -PassThru
  Write-Host "$name launcher started (pid $($process.Id), waiting for port $port)"
}

Start-PublicMediaServer 3210
Start-StudioProcess 'backend' './apps/backend' $backendPort
Start-StudioProcess 'orchestrator' './apps/orchestrator' $orchestratorPort
Start-StudioProcess 'frontend' './apps/frontend' 4200

$readyResults = @(
  Wait-StudioProcess 'public-media' 3210
  Wait-StudioProcess 'backend' $backendPort
  Wait-StudioProcess 'orchestrator' $orchestratorPort
  Wait-StudioProcess 'frontend' 4200
)

if ($readyResults -contains $false) {
  exit 1
}

Write-Host ''
Write-Host 'Social Studio is ready. Useful URLs:'
Write-Host '  Dashboard:     http://localhost:4200/social-studio'
Write-Host "  Backend API:   http://localhost:$backendPort"
Write-Host "  Orchestrator:  http://localhost:$orchestratorPort/health/status"
Write-Host 'Logs are in .studio-run/logs. Use scripts/stop-social-studio.ps1 to stop.'
