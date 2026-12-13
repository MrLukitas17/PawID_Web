# Inicia o reutiliza PawID sin depender del archivo seleccionado en VS Code.
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$nodeExecutable = (Get-Command node -ErrorAction Stop).Source
$serverScript = Join-Path $PSScriptRoot 'Servidor-Local.cjs'
function Site-Ready {
  & $nodeExecutable $serverScript --check
  if ($LASTEXITCODE -eq 0) { return $true }
  if ($LASTEXITCODE -eq 2) { throw 'El puerto 5500 sirve otro proyecto.' }
  return $false
}
if (Site-Ready) { Write-Output 'PawID ya esta disponible en http://localhost:5500/'; exit 0 }
$serverProcess = Start-Process -FilePath $nodeExecutable -ArgumentList ('"' + $serverScript + '"') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru
for ($attempt = 0; $attempt -lt 20; $attempt++) {
  Start-Sleep -Milliseconds 150
  if (Site-Ready) { Write-Output 'PawID disponible en http://localhost:5500/'; exit 0 }
  $serverProcess.Refresh()
  if ($serverProcess.HasExited) { throw 'No se pudo iniciar el servidor de PawID. Revisa el puerto 5500.' }
}
throw 'El servidor de PawID no respondio a tiempo.'
