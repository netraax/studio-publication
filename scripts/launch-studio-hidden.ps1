$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot 'start-social-studio.ps1')

$deadline = (Get-Date).AddSeconds(120)
$ready = $false
while ((Get-Date) -lt $deadline) {
  try {
    $response = Invoke-WebRequest -Uri 'http://localhost:4200/' -UseBasicParsing -TimeoutSec 3
    if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
      $ready = $true
      break
    }
  } catch {
    if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -lt 500) {
      $ready = $true
      break
    }
  }
  Start-Sleep -Seconds 3
}

if ($ready) {
  Start-Process 'http://localhost:4200/social-studio'
}
