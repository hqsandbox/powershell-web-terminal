$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$config = Get-Content -LiteralPath 'config.local.json' -Raw | ConvertFrom-Json
New-Item -ItemType Directory -Path '.run' -Force | Out-Null
$ErrorActionPreference = 'Continue'
& $config.node (Join-Path $PSScriptRoot 'server.mjs') > '.run\server.log' 2> '.run\server-error.log'
exit $LASTEXITCODE
