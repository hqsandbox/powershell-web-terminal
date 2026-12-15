param([switch]$LocalOnly)

$ErrorActionPreference = 'Stop'
$taskName = 'PowerShell Web Terminal'
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if (!$task -or ($LocalOnly -and $task.Actions.WorkingDirectory -ne $PSScriptRoot)) {
    throw 'Run setup.ps1 from the repository first.'
}
$repo = $task.Actions.WorkingDirectory
$config = Get-Content -LiteralPath (Join-Path $repo 'config.local.json') -Raw | ConvertFrom-Json
if ($task.State -ne 'Running') { Start-ScheduledTask -TaskName $taskName }

$target = "http://127.0.0.1:$($config.port)"
for ($attempt = 0; $attempt -lt 20; $attempt++) {
    $health = & curl.exe --silent --noproxy '*' --max-time 1 --output NUL --write-out '%{http_code}' $target
    if ($health -eq '403') { break }
    Start-Sleep -Milliseconds 500
}
if ($health -ne '403') { throw "Local server did not start. Check $repo\.run\server-error.log." }
if ($LocalOnly) { return }

$tailscale = Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'
if (!(Test-Path -LiteralPath $tailscale)) { $tailscale = (Get-Command tailscale.exe).Source }
$status = & $tailscale status --json | ConvertFrom-Json
if ($status.BackendState -ne 'Running') { throw 'Connect Tailscale on this PC, then retry.' }
$serve = & $tailscale serve status --json | ConvertFrom-Json
$url = [uri]$config.origin
$route = "$($url.Host):$($url.Port)"
$mapping = if ($serve.Web) { $serve.Web.PSObject.Properties[$route] }
$publicMapping = if ($serve.AllowFunnel) { $serve.AllowFunnel.PSObject.Properties[$route] }
if (!$mapping -or $publicMapping.Value -or $mapping.Value.Handlers.'/'.Proxy -ne $target) {
    throw 'The private Tailscale Serve route is missing. Run setup.ps1 from the repository.'
}
Write-Host "PowerShell Web Terminal is running. Open $($config.origin) on your phone."
