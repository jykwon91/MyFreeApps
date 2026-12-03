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
