$ErrorActionPreference = 'Stop'
$taskName = 'PowerShell Web Terminal'
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($task -and $task.Actions.WorkingDirectory -ne $PSScriptRoot) {
    throw "The task named '$taskName' points to a different copy."
}
if ($task.State -eq 'Running') { Stop-ScheduledTask -TaskName $taskName }

$configPath = Join-Path $PSScriptRoot 'config.local.json'
if (!(Test-Path -LiteralPath $configPath)) { return }
$previous = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
$listener = Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $previous.port `
    -State Listen -ErrorAction SilentlyContinue
if (!$listener) { return }

# Task Scheduler can leave a native child running. Match this copy before ending its process tree.
$serverPid = $listener.OwningProcess
$process = Get-CimInstance Win32_Process -Filter "ProcessId = $serverPid"
$serverPath = [regex]::Escape((Join-Path $PSScriptRoot 'server.mjs'))
if ($process.ExecutablePath -ne $previous.node -or $process.CommandLine -notmatch "\s`"?${serverPath}`"?\s*$") {
    throw "Local port $($previous.port) belongs to a different process."
}
& taskkill.exe /PID $serverPid /T /F | Out-Null
if ($LASTEXITCODE -ne 0 -and (Get-Process -Id $serverPid -ErrorAction SilentlyContinue)) {
    throw "Could not stop PowerShell Web Terminal (PID $serverPid)."
}
