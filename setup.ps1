param(
    [ValidateRange(1024, 65535)]
    [int]$Port = 7681,
    [ValidateRange(1, 65535)]
    [int]$HttpsPort = 443,
    [string]$Directory = $env:USERPROFILE,
    [string]$Login,
    [switch]$PowerShell7,
    [switch]$NoProfile
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$taskName = 'PowerShell Web Terminal'
$node = (Get-Command node.exe).Source
$windowsPowerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$shell = if ($PowerShell7) { (Get-Command pwsh.exe).Source } else { $windowsPowerShell }
$npm = (Get-Command npm.cmd).Source
$nodeVersion = [version]((& $node --version).TrimStart('v'))
if ($nodeVersion.Major -lt 24) { throw 'Install Node.js 24 or later.' }
$workingDirectory = (Get-Item -LiteralPath $Directory).FullName

$tailscale = Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'
if (!(Test-Path -LiteralPath $tailscale)) { $tailscale = (Get-Command tailscale.exe).Source }
$status = & $tailscale status --json | ConvertFrom-Json
if ($status.BackendState -ne 'Running' -or !$status.Self.DNSName) {
    throw 'Connect this Windows computer to Tailscale first.'
}
if (!$Login -and $status.User) {
    $profile = $status.User.PSObject.Properties[[string]$status.Self.UserID]
    $Login = $profile.Value.LoginName
}
if (!$Login) { throw 'Use -Login with the Tailscale login of the phone user.' }
$dnsName = $status.Self.DNSName.TrimEnd('.')
$origin = if ($HttpsPort -eq 443) { "https://$dnsName" } else { "https://${dnsName}:$HttpsPort" }
$target = "http://127.0.0.1:$Port"

$serve = & $tailscale serve status --json | ConvertFrom-Json
$mappingName = "${dnsName}:$HttpsPort"
$listener = if ($serve.TCP) { $serve.TCP.PSObject.Properties[[string]$HttpsPort] }
$mapping = if ($serve.Web) { $serve.Web.PSObject.Properties[$mappingName] }
$publicMapping = if ($serve.AllowFunnel) { $serve.AllowFunnel.PSObject.Properties[$mappingName] }
if ($listener -and (!$mapping -or $publicMapping.Value -or $mapping.Value.Handlers.'/'.Proxy -ne $target)) {
    throw "Tailscale port $HttpsPort is in use. Choose a different -HttpsPort."
}

& (Join-Path $PSScriptRoot 'stop.ps1')
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    throw "Local port $Port is in use. Choose a different -Port."
}

$npmCli = Join-Path (Split-Path -Parent $npm) 'node_modules\npm\bin\npm-cli.js'
if (Test-Path -LiteralPath $npmCli) {
    & $node $npmCli ci --no-fund
} else {
    & $npm ci --no-fund
}
if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
$localConfig = @{
    login = $Login
    origin = $origin
    port = $Port
    shell = $shell
    noProfile = $NoProfile.IsPresent
    directory = $workingDirectory
    node = $node
}
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'config.local.json'), ($localConfig | ConvertTo-Json))

$identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $windowsPowerShell `
    -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$(Join-Path $PSScriptRoot 'start.ps1')`"" `
    -WorkingDirectory $PSScriptRoot
$principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $identity
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName $taskName -Action $action -Principal $principal `
    -Trigger $trigger -Settings $settings -Force | Out-Null
& (Join-Path $PSScriptRoot 'launch.ps1') -LocalOnly

& $tailscale serve --bg "--https=$HttpsPort" $target
if ($LASTEXITCODE -ne 0) { throw 'Tailscale Serve setup failed. Check the message above.' }
$source = Join-Path $PSScriptRoot 'launch.ps1'
$launcher = Join-Path $env:USERPROFILE 'web-terminal.ps1'
if (!(Test-Path -LiteralPath $launcher)) {
    Copy-Item -LiteralPath $source -Destination $launcher
} elseif ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $launcher).Hash) {
    Write-Warning "A different launcher already exists at $launcher. Run launch.ps1 from the repository."
}
Write-Host "Open $origin from the phone with Tailscale connected."
