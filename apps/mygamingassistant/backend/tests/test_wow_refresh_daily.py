"""The unattended daily refresh: its prompt and its Windows runner must agree."""
from __future__ import annotations

import re
from pathlib import Path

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
