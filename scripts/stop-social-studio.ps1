param()

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$runDir = Join-Path $root '.studio-run'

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

function Stop-StudioProcess($name, $port, $signature) {
  $ownerPid = Get-PortOwner $port
  if ($ownerPid) {
    $ownerInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $ownerPid" -ErrorAction SilentlyContinue
    $cmd = if ($ownerInfo -and $ownerInfo.CommandLine) { $ownerInfo.CommandLine } else { '' }
    if ($cmd.Contains($root) -or $cmd.Contains($signature)) {
      Write-Host "Stopping $name (pid $ownerPid, port $port)"
      & taskkill.exe /PID $ownerPid /T /F | Out-Null
    } else {
      Write-Host "Skipping $name : port $port is owned by pid $ownerPid which is not a Studio process."
      $ownerPid = 0
    }
  }

  $pidFile = Join-Path $runDir "$name.pid"
  if (Test-Path $pidFile) {
    $studioPid = [int](Get-Content $pidFile)
    if ($studioPid -and $studioPid -ne $ownerPid) {
      $processInfo = Get-CimInstance Win32_Process -Filter "ProcessId = $studioPid" -ErrorAction SilentlyContinue
      if ($processInfo -and $processInfo.CommandLine -and $processInfo.CommandLine.Contains($root)) {
        Write-Host "Stopping $name launcher/process (pid $studioPid)"
        & taskkill.exe /PID $studioPid /T /F | Out-Null
      }
    }
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  }

  $deadline = (Get-Date).AddSeconds(15)
  while ((Get-Date) -lt $deadline -and (Get-PortOwner $port)) {
    Start-Sleep -Milliseconds 500
  }
}

Stop-StudioProcess 'frontend' 4200 'next/dist/bin/next'
Stop-StudioProcess 'orchestrator' $orchestratorPort 'dist/apps/orchestrator/src/main.js'
Stop-StudioProcess 'backend' $backendPort 'dist/apps/backend/src/main.js'
Stop-StudioProcess 'public-media' 3210 'serve-public-uploads.js'

Write-Host 'Studio application processes stopped. Docker infrastructure is left running.'
Write-Host 'To stop it too: docker compose -f docker-compose.dev.yaml stop postiz-postgres postiz-redis temporal'
