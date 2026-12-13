"""scripts/agent/bg-registry.py: rows are added on top and closed by title."""
import os
import subprocess
import sys
from pathlib import Path

import pytest

AGENT = Path(__file__).resolve().parents[1] / "agent"
SCRIPT = AGENT / "bg-registry.py"
sys.path.insert(0, str(AGENT))

from file_lock import locked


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


def test_text_outside_ascii_survives_in_utf8_whatever_the_locale(tmp_path: Path) -> None:
    registry = tmp_path / "reg.md"
    registry.write_text("older — ✅\n", encoding="utf-8")
    start(registry, "métro → phone")
    assert run(registry, "stop", "métro → phone").returncode == 0
    text = registry.read_text(encoding="utf-8")
    assert "## STOPPED: métro → phone (session s1)" in text
    assert text.endswith("older — ✅\n")


def test_a_write_waits_while_another_process_holds_the_lock(tmp_path: Path) -> None:
    registry = tmp_path / "reg.md"
    command = [sys.executable, str(SCRIPT), "start", "metro", "--session", "s1", "--why", "w", "--stop", "kill 1",
               "--writes", "none"]
    with locked(Path(f"{registry}.lock")):
        waiter = subprocess.Popen(command, env={**os.environ, "BG_REGISTRY": str(registry)})
        # On Windows, past the ten seconds after which its own locking call gives up.
        with pytest.raises(subprocess.TimeoutExpired):
            waiter.wait(timeout=12 if sys.platform == "win32" else 2)
        assert not registry.exists()
    assert waiter.wait(timeout=30) == 0
    assert "## ACTIVE: metro (session s1)" in registry.read_text()


def test_simultaneous_writers_lose_no_rows(tmp_path: Path) -> None:
    registry = tmp_path / "reg.md"
    env = {**os.environ, "BG_REGISTRY": str(registry)}
    writers = [
        subprocess.Popen([sys.executable, str(SCRIPT), "start", f"job{i}", "--session", "s1", "--why", "w",
                          "--stop", "kill 1", "--writes", "none"], env=env)
        for i in range(12)
    ]
    assert [writer.wait(timeout=60) for writer in writers] == [0] * 12
    text = registry.read_text()
    assert all(f"## ACTIVE: job{i} (session s1)" in text for i in range(12))
