# Empaqueta Mi Rincon webOS con su servicio local (proxy de Mediaset).
# Requiere la CLI oficial de webOS: npm install -g @webos-tools/cli
# Uso, desde esta carpeta:  .\empaquetar.ps1
$ErrorActionPreference = "Stop"
if (-not (Get-Command ares-package -ErrorAction SilentlyContinue)) {
    Write-Host "No se encuentra ares-package. Instala la CLI: npm install -g @webos-tools/cli"
    exit 1
}
Set-Location $PSScriptRoot
ares-package app service -o .
if ($LASTEXITCODE -ne 0) {
    Write-Host "ares-package ha fallado (codigo $LASTEXITCODE)."
    exit $LASTEXITCODE
}
Write-Host "IPK generado en $PSScriptRoot"
