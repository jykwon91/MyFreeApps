"""The unattended daily refresh: its prompt and its runners (run.sh on the Mac, run.ps1 on the legacy Windows PC) must agree."""
from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

DAILY = Path(__file__).resolve().parents[1] / "scripts" / "wow_refresh" / "daily"


def _read(name: str) -> str:
    return (DAILY / name).read_text(encoding="utf-8")


def test_runner_accepts_exactly_the_results_the_prompt_asks_for() -> None:
    asked = set(re.findall(r"^RESULT: ([a-z-]+)$", _read("prompt.md"), re.MULTILINE))
    accepted = re.search(r"\^RESULT: \(([a-z|-]+)\)", _read("run.ps1"))
    assert accepted is not None
    assert asked == set(accepted.group(1).split("|"))


def test_unattended_run_never_skips_permission_checks() -> None:
    runner = _read("run.ps1")
    assert "'--permission-mode', 'auto'" in runner
    assert "'--strict-mcp-config'" in runner
    assert "skip-permissions" not in runner
    assert "bypassPermissions" not in runner


def test_prompt_follows_the_runbook_and_scripts_stay_ascii() -> None:
    assert "docs/wow-forever-refresh.md" in _read("prompt.md")
    # Windows PowerShell 5.1 reads BOM-less files in the ANSI codepage.
    for name in ("prompt.md", "run.ps1", "install.ps1"):
        assert _read(name).isascii(), name


def test_runner_stops_when_its_installed_copy_differs_from_origin_main() -> None:
    """The task runs the copy install.ps1 made, so a changed run.ps1 (the MGA_UNATTENDED guard) reaches the PC only on reinstall."""
    runner = _read("run.ps1")
    assert "Get-FileHash $PSCommandPath" in runner
    assert 'scripts\\wow_refresh\\daily\\run.ps1"' in runner
    assert "Re-run install.ps1 from the worktree this run left behind" in runner
    assert "Join-Path (Split-Path $current) 'install.ps1'" in runner
    assert "git pull first" in runner
    assert runner.index("Get-FileHash $PSCommandPath") < runner.index("$env:MGA_UNATTENDED = '1'")
    assert "Copy-Item (Join-Path $PSScriptRoot 'run.ps1') $runner" in _read("install.ps1")


def test_prompt_says_which_result_to_print_when_a_provenance_check_stops_the_run() -> None:
    prompt = _read("prompt.md")
    assert "`check --record` stops" in prompt and "RESULT: failed" in prompt


# --- macOS: run.sh + install.sh (launchd) ------------------------------------

SH_RUNNER = "run.sh"


def test_mac_runner_accepts_exactly_the_results_the_prompt_asks_for() -> None:
    asked = set(re.findall(r"^RESULT: ([a-z-]+)$", _read("prompt.md"), re.MULTILINE))
    accepted = re.search(r"RESULT: \(([a-z|-]+)\)", _read(SH_RUNNER))
    assert accepted is not None
    assert asked == set(accepted.group(1).split("|"))


def test_mac_runner_keeps_run_ps1s_claude_flags_and_never_skips_permission_checks() -> None:
    runner = _read(SH_RUNNER)
    assert '-p --model "$MODEL" --permission-mode auto --strict-mcp-config' in runner
    assert "skip-permissions" not in runner
    assert "bypassPermissions" not in runner


def test_mac_runner_exports_mga_unattended_before_it_starts_claude() -> None:
    runner = _read(SH_RUNNER)
    assert "export MGA_UNATTENDED=1" in runner
    assert runner.index("export MGA_UNATTENDED=1") < runner.index('exec "$CLAUDE"')


def test_mac_runner_stops_when_its_installed_copy_differs_from_origin_main() -> None:
    runner = _read(SH_RUNNER)
    assert 'shasum -a 256 "$SELF"' in runner
    assert "scripts/wow_refresh/daily/run.sh" in runner
    assert "Re-run install.sh from the worktree this run left behind" in runner
    assert "git pull first" in runner
    # The check happens before the run is allowed to start Claude or touch the credentials.
    assert runner.index('shasum -a 256 "$SELF"') < runner.index("export MGA_UNATTENDED=1")
    assert runner.index('shasum -a 256 "$SELF"') < runner.index('cp "$REPO/$file"')
    assert 'cp "$HERE/run.sh" "$RUNNER.tmp"' in _read("install.sh")


def test_mac_runner_takes_a_lock_so_two_runs_never_overlap() -> None:
    runner = _read(SH_RUNNER)
    assert 'mkdir "$LOCK"' in runner
    assert 'ps -p "$1" -o command=' in runner
    assert "trap cleanup EXIT" in runner
    assert runner.index("if ! take_lock") < runner.index("git -C \"$REPO\" fetch")


def test_mac_runner_leaves_the_game_cache_paths_to_wow_client_paths() -> None:
    runner = _read(SH_RUNNER)
    assert "World of Warcraft" not in runner
    assert "export WOW_FOREVER" not in runner


def test_mac_runner_never_echoes_or_logs_the_secret_files() -> None:
    runner = _read(SH_RUNNER)
    assert "set -x" not in runner and "set -o xtrace" not in runner
    assert "source " not in runner and "\n. " not in runner
    for line in runner.splitlines():
        if re.search(r"\b(echo|printf|cat)\b", line):
            assert ".env" not in line, line
    # Copied in without being read, and removed from a kept worktree.
    assert 'cp "$REPO/$file" "$WORKTREE/$file"' in runner
    assert 'rm -f "$1/$APP/.env" "$1/$APP/scripts/.env.r2"' in runner
    assert "trap cleanup EXIT" in runner


def test_mac_runner_runs_headless() -> None:
    runner = _read(SH_RUNNER)
    assert "open -a" not in runner and "Terminal" not in runner
    assert "display notification" in runner


def test_install_sh_only_prints_unless_told_to_apply() -> None:
    installer = DAILY / "install.sh"
    result = subprocess.run(
        ["bash", str(installer)],
        capture_output=True,
        text=True,
        env={**os.environ, "HOME": "/nonexistent-home"},
        check=False,
    )
    assert result.returncode == 0, result.stderr
    assert "Dry run: nothing is written or loaded" in result.stdout
    assert "would run: launchctl bootstrap" in result.stdout
    assert "org.myfreeapps.mga-wow-refresh" in result.stdout
    assert "<integer>6</integer>" in result.stdout
    assert not Path("/nonexistent-home").exists()


def test_install_sh_uninstall_is_also_a_dry_run_by_default() -> None:
    result = subprocess.run(
        ["bash", str(DAILY / "install.sh"), "--uninstall"],
        capture_output=True,
        text=True,
        env={**os.environ, "HOME": "/nonexistent-home"},
        check=False,
    )
    assert result.returncode == 0, result.stderr
    assert "would run: launchctl bootout" in result.stdout
    assert "would run: rm -f" in result.stdout


def test_install_sh_writes_files_and_loads_the_agent_only_behind_apply() -> None:
    installer = _read("install.sh")
    assert "--apply) APPLY=1" in installer
    assert 'if [ "$APPLY" -eq 1 ]' in installer
    assert "launchctl bootstrap" in installer
    assert "org.myfreeapps.mga-wow-refresh" in installer
    assert "Library/LaunchAgents" in installer and "Library/Application Support/MGAWowRefresh" in installer


@pytest.mark.parametrize("name", [SH_RUNNER, "install.sh"])
def test_shell_scripts_parse_and_are_executable(name: str) -> None:
    path = DAILY / name
    assert subprocess.run(["bash", "-n", str(path)], check=False).returncode == 0
    if sys.platform != "win32":
        assert os.access(path, os.X_OK)
    assert _read(name).isascii(), name


def test_windows_runner_removes_the_copied_secrets_on_every_way_out() -> None:
    runner = _read("run.ps1")
    assert "try {" in runner and "finally {" in runner
    assert runner.index("try {") < runner.index("Copy-Item $source") < runner.index("finally {")
    assert runner.index("Remove-Item (Join-Path $worktree $file) -Force") > runner.index("finally {")
    # Credentials a killed run left behind are cleared at the start of the next one.
    assert runner.index("Get-ChildItem \"$Repo-worktrees\"") < runner.index("git -C $Repo fetch")


JUNK = re.compile(r"(-E|\.bak|\.orig|\.rej|\.tmp|~)$|(^|/)\.DS_Store$")


def test_no_editor_or_sed_leftovers_are_tracked() -> None:
    """BSD `sed -i -E ...` without an empty backup suffix leaves `<file>-E` behind; the daily agent once committed one."""
    app = DAILY.parents[3]
    tracked = subprocess.run(
        ["git", "ls-files", "--", str(app)], cwd=app, capture_output=True, text=True, check=True,
    ).stdout.splitlines()
    assert [path for path in tracked if JUNK.search(path)] == []
