# Registers (or updates) the daily "MGA WoW data refresh" Windows task for the
# current user. Re-run it after run.ps1 changes: the task runs a copy, because
# the primary checkout may be parked on an older commit. prompt.md is read from
# origin/main on every run.
#   powershell -File install.ps1 -Repo C:\path\to\MyFreeApps [-At 06:00]
#   Remove: Unregister-ScheduledTask -TaskName "MGA WoW data refresh" -Confirm:$false
param(
    [Parameter(Mandatory = $true)][string]$Repo,
    [string]$At = '06:00'
)

$ErrorActionPreference = 'Stop'
$stateDir = Join-Path $env:LOCALAPPDATA 'MGAWowRefresh'
New-Item -ItemType Directory -Force $stateDir | Out-Null
$runner = Join-Path $stateDir 'run.ps1'
Copy-Item (Join-Path $PSScriptRoot 'run.ps1') $runner -Force

$repoPath = (Resolve-Path $Repo).Path.TrimEnd('\')
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$arguments = "--headless `"$powershell`" -NoProfile -ExecutionPolicy Bypass -File `"$runner`" -Repo `"$repoPath`""
$action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument $arguments
$trigger = New-ScheduledTaskTrigger -Daily -At $At
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew `
    -ExecutionTimeLimit (New-TimeSpan -Hours 4) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'MGA WoW data refresh' -Action $action -Trigger $trigger `
    -Settings $settings -Description 'Daily WoW Forever data refresh (MyFreeApps)' -Force | Out-Null
Get-ScheduledTask -TaskName 'MGA WoW data refresh' | Get-ScheduledTaskInfo | Select-Object TaskName, NextRunTime
