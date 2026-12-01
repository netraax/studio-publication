param()

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$runDir = Join-Path $root '.studio-run'

foreach ($name in @('frontend', 'orchestrator', 'backend')) {
  $pidFile = Join-Path $runDir "$name.pid"
  if (-not (Test-Path $pidFile)) { continue }
  $studioPid = [int](Get-Content $pidFile)
  $process = Get-Process -Id $studioPid -ErrorAction SilentlyContinue
  if ($process) {
    Write-Host "Stopping $name (pid $studioPid)"
    & taskkill.exe /PID $studioPid /T /F | Out-Null
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

Write-Host 'Studio application processes stopped. Docker infrastructure is left running.'
Write-Host 'To stop it too: docker compose -f docker-compose.dev.yaml stop postiz-postgres postiz-redis temporal'
