# The daily WoW Forever data refresh, run by the "MGA WoW data refresh" Windows
# task (see install.ps1). Makes a fresh worktree off origin/main, runs Claude
# Code headless on prompt.md, and shows a notification when a person is needed.
# It has to run on the PC with the game: the refresh reads the client's caches.
param(
    [Parameter(Mandatory = $true)][string]$Repo,
    [string]$Model = 'sonnet',
    [string]$StateDir = (Join-Path $env:LOCALAPPDATA 'MGAWowRefresh'),
    # Under the task's 4-hour limit, so a hung run is reported from here.
    [int]$TimeoutMinutes = 210,
    # Does the setup and cleanup without starting Claude.
    [switch]$DryRun
)

$ErrorActionPreference = 'Continue'
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$logDir = Join-Path $StateDir 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir "$stamp.log"
$worktree = Join-Path "$Repo-worktrees" "wow-daily-$stamp"

function Write-RunLog([string]$Text) {
    "$(Get-Date -Format 'HH:mm:ss') $Text" | Out-File -FilePath $log -Append -Encoding utf8
}

function Show-RunNotice([string]$Text) {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $icon = New-Object System.Windows.Forms.NotifyIcon
    $icon.Icon = [System.Drawing.SystemIcons]::Warning
    $icon.Visible = $true
    $icon.ShowBalloonTip(20000, 'WoW Forever data refresh', $Text, 'Warning')
    Start-Sleep -Seconds 20
    $icon.Dispose()
}

function Stop-Run([string]$Why) {
    Write-RunLog "FAILED: $Why"
    if (-not $DryRun) { Show-RunNotice "$Why Log: $log" }
    exit 1
}

# A run killed from outside (reboot, task limit) never got to report itself.
$previous = Get-ChildItem $logDir -Filter '*.log' | Sort-Object Name | Select-Object -Last 1
if (-not $DryRun -and $previous -and -not (Select-String -Path $previous.FullName -Pattern ' (done|FAILED): ' -Quiet)) {
    Show-RunNotice "The previous run never finished. Log: $($previous.FullName)"
}

$app = 'apps\mygamingassistant\backend'
# A run killed hard (power loss, a killed task) never removed its copied credentials: clear every leftover worktree's.
Get-ChildItem "$Repo-worktrees" -Directory -Filter 'wow-daily-*' -ErrorAction SilentlyContinue | ForEach-Object {
    foreach ($file in "$app\.env", "$app\scripts\.env.r2") { Remove-Item (Join-Path $_.FullName $file) -Force -ErrorAction SilentlyContinue }
}

Write-RunLog "start repo=$Repo worktree=$worktree dryRun=$DryRun"

git -C $Repo fetch --quiet origin main 2>&1 | Out-File $log -Append -Encoding utf8
if ($LASTEXITCODE -ne 0) { Stop-Run 'git fetch failed.' }
git -C $Repo worktree add --quiet --detach $worktree origin/main 2>&1 | Out-File $log -Append -Encoding utf8
if ($LASTEXITCODE -ne 0) { Stop-Run 'Could not create the worktree.' }

# Every way out (Stop-Run's exit, the timeout, an error) leaves no credentials in a kept worktree.
try {

    # The task runs the copy install.ps1 made, so a change to run.ps1 (the MGA_UNATTENDED guard below, for one) reaches the PC
    # only when install.ps1 is run again. A copy that differs from origin/main's stops here instead of running out of date.
    $current = Join-Path $worktree "$app\scripts\wow_refresh\daily\run.ps1"
    if (-not (Test-Path $current)) { Stop-Run 'run.ps1 is missing on origin/main.' }
    if ((Get-FileHash $PSCommandPath).Hash -ne (Get-FileHash $current).Hash) {
        # install.ps1 from this worktree copies exactly the bytes compared here; from a checkout parked on an older commit it would copy the stale file again.
        $installer = Join-Path (Split-Path $current) 'install.ps1'
        Stop-Run "This installed run.ps1 is out of date with origin/main. Re-run install.ps1 from the worktree this run left behind: powershell -File $installer -Repo $Repo (from the main checkout instead, git pull first)."
    }
    foreach ($file in "$app\.env", "$app\scripts\.env.r2") {
        $source = Join-Path $Repo $file
        if (-not (Test-Path $source)) { Stop-Run "Missing $source." }
        try { Copy-Item $source (Join-Path $worktree $file) -ErrorAction Stop }
        catch { Stop-Run "Could not copy ${source}: $_" }
    }

    $scripts = Join-Path $Repo "$app\.venv\Scripts"
    if (-not (Test-Path (Join-Path $scripts 'python.exe'))) { Stop-Run "Missing the backend venv at $scripts." }
    $env:PATH = "$scripts;$env:PATH"
    $env:PYTHONPATH = "$(Join-Path $worktree 'packages\shared-backend');$(Join-Path $worktree $app)"

    $result = 'failed'
    if ($DryRun) {
        Push-Location (Join-Path $worktree $app)
        python -m scripts.wow_refresh check 2>&1 | Out-File $log -Append -Encoding utf8
        $code = $LASTEXITCODE
        Pop-Location
        if ($code -eq 0 -or $code -eq 10) { $result = 'nothing-new' }
        Write-RunLog "dry run: check exited $code"
    }
    else {
        $promptFile = Join-Path $worktree "$app\scripts\wow_refresh\daily\prompt.md"
        if (-not (Test-Path $promptFile)) { Stop-Run 'prompt.md is missing on origin/main.' }
        $claude = (Get-Command claude -ErrorAction SilentlyContinue).Source
        if (-not $claude) { Stop-Run 'claude is not on PATH.' }
        # Read by scripts.unattended: the runbook's accept-an-upstream-change steps refuse to run under it.
        $env:MGA_UNATTENDED = '1'
        $outFile = Join-Path $logDir "$stamp.claude.txt"
        $errFile = Join-Path $logDir "$stamp.claude-errors.txt"
        # --strict-mcp-config: an unattended run reading web pages gets no mail or drive tools.
        $process = Start-Process -FilePath $claude -WorkingDirectory $worktree -NoNewWindow -PassThru `
            -ArgumentList '-p', '--model', $Model, '--permission-mode', 'auto', '--strict-mcp-config' `
            -RedirectStandardInput $promptFile -RedirectStandardOutput $outFile -RedirectStandardError $errFile
        if (-not $process) { Stop-Run 'Could not start claude.' }
        # Reading Handle now is what makes ExitCode available after the process ends.
        $null = $process.Handle
        if (-not $process.WaitForExit($TimeoutMinutes * 60000)) {
            taskkill /PID $process.Id /T /F 2>&1 | Out-File $log -Append -Encoding utf8
            Stop-Run "claude ran past $TimeoutMinutes minutes and was stopped; check for an open or merged PR."
        }
        $code = $process.ExitCode
        $output = @(Get-Content $outFile -Encoding utf8) + @(Get-Content $errFile -Encoding utf8)
        $output | Out-File $log -Append -Encoding utf8
        $last = $output | Where-Object { $_ -match '^RESULT: (nothing-new|shipped|left-open|failed)\s*$' } | Select-Object -Last 1
        if ($code -eq 0 -and $last) { $result = ($last -replace '^RESULT:\s*', '').Trim() }
        Write-RunLog "claude exited $code, result=$result"
    }

    # A worktree with unfinished work is kept for a person, without the credentials.
    $dirty = git -C $worktree status --porcelain
    if ($LASTEXITCODE -ne 0) { Stop-Run "git status failed; kept $worktree." }
    if ($result -eq 'nothing-new' -and $dirty -and -not $DryRun) { $result = 'failed' }
    if ($result -in 'nothing-new', 'shipped' -and -not $dirty) {
        git -C $Repo worktree remove --force $worktree 2>&1 | Out-File $log -Append -Encoding utf8
        if ($LASTEXITCODE -ne 0) { Stop-Run "Could not remove $worktree." }
    }
    else {
        foreach ($file in "$app\.env", "$app\scripts\.env.r2") {
            Remove-Item (Join-Path $worktree $file) -Confirm:$false
        }
        Write-RunLog "kept $worktree"
    }

    Get-ChildItem $logDir -File |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } |
        Remove-Item -Confirm:$false

    if ($result -eq 'left-open') { if (-not $DryRun) { Show-RunNotice "A refresh PR is waiting for you. Log: $log" } }
    if ($result -eq 'failed') { Stop-Run 'The run failed.' }
    Write-RunLog "done: $result"
}
finally {
    foreach ($file in "$app\.env", "$app\scripts\.env.r2") {
        Remove-Item (Join-Path $worktree $file) -Force -ErrorAction SilentlyContinue
    }
}
