$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot 'start-social-studio.ps1')

$deadline = (Get-Date).AddSeconds(120)
$ready = $false
while ((Get-Date) -lt $deadline) {
  $frontendReady = $false
  $backendReady = $false

  try {
    $frontendResponse = Invoke-WebRequest -Uri 'http://localhost:4200/' -UseBasicParsing -TimeoutSec 3
    $frontendReady = $frontendResponse.StatusCode -ge 200 -and $frontendResponse.StatusCode -lt 500
  } catch {
    if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -lt 500) {
      $frontendReady = $true
    }
  }

  try {
    $backendResponse = Invoke-WebRequest -Uri 'http://localhost:3100/auth/can-register' -UseBasicParsing -TimeoutSec 3
    $backendReady = $backendResponse.StatusCode -eq 200
  } catch {}

  if ($frontendReady -and $backendReady) {
    $ready = $true
    break
  }

  Start-Sleep -Seconds 3
}

if ($ready) {
  $dashboardUrl = 'http://localhost:4200/social-studio'
  $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($nodeCommand) {
    try {
      $loginUrl = & $nodeCommand.Source (Join-Path $PSScriptRoot 'create-studio-login-url.js') 2>$null | Select-Object -Last 1
      if ($loginUrl -match '^http://localhost:\d+/auth/local-login\?ticket=[a-f0-9]{96}$') {
        $dashboardUrl = $loginUrl
      }
    } catch {}
  }
  Start-Process $dashboardUrl
}
