$ErrorActionPreference = 'Stop'

$root = Join-Path $env:LOCALAPPDATA 'GameWiki'
$cluster = Join-Path $root 'postgres-dev'
$bin = Join-Path $root 'tooling\node_modules\@embedded-postgres\windows-x64\native\bin'
$pgCtl = Join-Path $bin 'pg_ctl.exe'
$credentialPath = 'HKCU:\Software\GameWiki\LocalDev'

if (!(Test-Path -LiteralPath $pgCtl) -or !(Test-Path -LiteralPath $credentialPath)) {
    throw 'The per-user GameWiki PostgreSQL instance has not been configured.'
}

$secret = ConvertTo-SecureString (Get-ItemPropertyValue -Path $credentialPath -Name AppPassword)
$credential = [pscredential]::new('gamewiki', $secret)
$password = [uri]::EscapeDataString($credential.GetNetworkCredential().Password)
$previousUrl = $env:DATABASE_URL
$previousHost = $env:GAMEWIKI_API_HOST
$previousPort = $env:GAMEWIKI_API_PORT

try {
    & $pgCtl -D $cluster status
    if ($LASTEXITCODE -eq 3) {
        & $pgCtl -D $cluster -l (Join-Path $root 'postgres-dev.log') -o '-h 127.0.0.1 -p 55438' -w start
    }
    if ($LASTEXITCODE -ne 0) { throw 'Unable to start the GameWiki PostgreSQL instance.' }

    $env:DATABASE_URL = "postgresql://gamewiki:${password}@127.0.0.1:55438/gamewiki"
    $env:GAMEWIKI_API_HOST = '127.0.0.1'
    $env:GAMEWIKI_API_PORT = '3000'
    Push-Location (Split-Path -Parent $PSScriptRoot)
    try {
        cargo run
        if ($LASTEXITCODE -ne 0) { throw "Backend exited with code $LASTEXITCODE." }
    } finally {
        Pop-Location
    }
} finally {
    $env:DATABASE_URL = $previousUrl
    $env:GAMEWIKI_API_HOST = $previousHost
    $env:GAMEWIKI_API_PORT = $previousPort
}
