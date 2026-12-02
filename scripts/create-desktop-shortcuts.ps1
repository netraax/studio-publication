param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$desktop = [Environment]::GetFolderPath('Desktop')
$icon = Join-Path $root 'assets\studio-publication.ico'
$wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'
$shell = New-Object -ComObject WScript.Shell

$items = @(
  @{
    Name = 'Studio Publication.lnk'
    Script = 'start-studio-hidden.vbs'
    Description = 'Démarrer Studio Publication et ouvrir le dashboard'
  },
  @{
    Name = 'Arreter Studio Publication.lnk'
    Script = 'stop-studio-hidden.vbs'
    Description = 'Arrêter les processus Studio Publication'
  }
)

foreach ($item in $items) {
  $shortcut = $shell.CreateShortcut((Join-Path $desktop $item.Name))
  $shortcut.TargetPath = $wscript
  $shortcut.Arguments = '"' + (Join-Path $root ('scripts\' + $item.Script)) + '"'
  $shortcut.WorkingDirectory = $root
  $shortcut.IconLocation = $icon
  $shortcut.Description = $item.Description
  $shortcut.WindowStyle = 7
  $shortcut.Save()
}

Write-Host 'Desktop shortcuts created.'
