"""scripts/agent/bg-registry.py: rows are added on top and closed by title."""
import os
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "agent" / "bg-registry.py"


def run(registry: Path, *args: str) -> subprocess.CompletedProcess:
    env = {**os.environ, "BG_REGISTRY": str(registry)}
    return subprocess.run([sys.executable, str(SCRIPT), *args], env=env, capture_output=True, text=True)


def start(registry: Path, title: str) -> None:
    result = run(registry, "start", title, "--session", "s1", "--why", "w", "--stop", "kill 1", "--writes", "none")
    assert result.returncode == 0, result.stderr


def test_start_adds_the_row_on_top_and_keeps_older_text(tmp_path: Path) -> None:
    registry = tmp_path / "reg.md"
    registry.write_text("older\n")
    start(registry, "metro")
    text = registry.read_text()
    assert text.startswith("## ACTIVE: metro (session s1)\n")
    assert "- **Stop:** kill 1" in text
    assert text.endswith("older\n")


def test_stop_closes_only_the_named_row(tmp_path: Path) -> None:
    registry = tmp_path / "reg.md"
    start(registry, "metro")
    start(registry, "metro two")
    assert run(registry, "stop", "metro", "--outcome", "done").returncode == 0
    text = registry.read_text()
    assert "## STOPPED: metro (session s1)" in text
    assert "## ACTIVE: metro two (session s1)" in text
    assert "done" in text


def test_stopping_an_unknown_row_fails(tmp_path: Path) -> None:
    result = run(tmp_path / "reg.md", "stop", "nothing")
    assert result.returncode != 0
    assert "no active row titled: nothing" in result.stderr
