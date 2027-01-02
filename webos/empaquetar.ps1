# Empaqueta Mi Rincon webOS con su servicio local (proxy de Mediaset).
# Requiere la CLI oficial de webOS: npm install -g @webos-tools/cli
# Uso, desde esta carpeta:  .\empaquetar.ps1
$ErrorActionPreference = "Stop"
if (-not (Get-Command ares-package -ErrorAction SilentlyContinue)) {
    Write-Host "No se encuentra ares-package. Instala la CLI: npm install -g @webos-tools/cli"
    exit 1
}
Set-Location $PSScriptRoot
$version = (Get-Content app/appinfo.json -Raw | ConvertFrom-Json).version
if (-not (Select-String -Path app/js/app.js -SimpleMatch "APP_VERSION = `"$version`"" -Quiet)) {
    Write-Host "APP_VERSION en app/js/app.js no coincide con la version $version de appinfo.json."
    exit 1
}

# Clave de Trakt: traktClientId y traktClientSecret de local.properties, solo en una copia temporal de la app.
# El Client ID no es secreto: si la aplicacion de Trakt no tiene Client Secret, el IPK se puede publicar.
# Con .public_build = 1 (IPK para publicar) no se incluye si hay secreto.
$keys = @{}
$props = Join-Path $PSScriptRoot "..\local.properties"
$public = Join-Path $PSScriptRoot "..\.public_build"
$isPublic = (Test-Path $public) -and ((Get-Content $public -Raw).Trim() -eq "1")
if (Test-Path $props) {
    foreach ($line in Get-Content $props) {
        if ($line -match '^\s*(traktClientId|traktClientSecret)\s*=\s*([0-9A-Za-z_-]+)\s*$') { $keys[$Matches[1]] = $Matches[2] }
    }
}
if ($isPublic -and $keys["traktClientSecret"]) { $keys = @{} }
$staging = Join-Path ([IO.Path]::GetTempPath()) ("mirincon-webos-" + [guid]::NewGuid())
try {
    New-Item -ItemType Directory $staging | Out-Null
    Copy-Item app, service $staging -Recurse
    if ($keys["traktClientId"]) {
        $js = 'window.MiRinconTraktConfig = { clientId: "' + $keys["traktClientId"] + '", clientSecret: "' + $keys["traktClientSecret"] + '" };'
        Set-Content (Join-Path $staging "app\js\trakt_config.js") $js -Encoding ascii
    }
    ares-package (Join-Path $staging "app") (Join-Path $staging "service") -o .
    $code = $LASTEXITCODE
} finally {
    if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
}
if ($code -ne 0) {
    Write-Host "ares-package ha fallado (codigo $code)."
    exit $code
}
if ($keys["traktClientId"] -and -not $keys["traktClientSecret"]) {
    Write-Host "Incluye tu Client ID de Trakt, sin secreto: se puede publicar."
} elseif ($keys["traktClientId"]) {
    Write-Host "Incluye tu clave de Trakt: es para uso propio, no publiques este IPK."
} else {
    Write-Host "Sin clave de Trakt: se escribe en la tele, en Ajustes."
}
Write-Host "IPK generado en $PSScriptRoot"
