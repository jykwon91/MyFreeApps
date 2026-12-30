"""The shell healthcheck for a heartbeat file: fresh, stale and missing, run for real."""
from __future__ import annotations

import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest

from platform_shared.workers.heartbeat_healthcheck import heartbeat_healthcheck_test


@pytest.fixture
def gnu_stat_path(tmp_path: Path) -> str:
    """A PATH whose ``stat`` takes ``-c`` (coreutils, as in the container images).

    macOS ships BSD stat; Homebrew's coreutils provides ``gstat``. Skips only
    when neither exists; Linux CI always runs it.
    """
    if subprocess.run(["stat", "-c", "%Y", "/"], capture_output=True).returncode == 0:
        return os.environ["PATH"]
    gstat = shutil.which("gstat")
    if gstat is None:
        pytest.skip("needs GNU stat (Linux, or gstat from coreutils)")
    shim = tmp_path / "bin"
    shim.mkdir()
    (shim / "stat").symlink_to(gstat)
    return f"{shim}{os.pathsep}{os.environ['PATH']}"


def _run(test: list[str], path_env: str) -> int:
    assert test[0] == "CMD-SHELL"
    return subprocess.run(["sh", "-c", test[1]], env={**os.environ, "PATH": path_env}, capture_output=True).returncode


def test_fresh_heartbeat_is_healthy(tmp_path: Path, gnu_stat_path: str) -> None:
    heartbeat = tmp_path / "hb"
    heartbeat.touch()
    assert _run(heartbeat_healthcheck_test(str(heartbeat), 45), gnu_stat_path) == 0


def test_stale_heartbeat_is_unhealthy(tmp_path: Path, gnu_stat_path: str) -> None:
    heartbeat = tmp_path / "hb"
    heartbeat.touch()
    old = time.time() - 60
    os.utime(heartbeat, (old, old))
    assert _run(heartbeat_healthcheck_test(str(heartbeat), 45), gnu_stat_path) == 1


def test_heartbeat_just_inside_the_limit_is_healthy(tmp_path: Path, gnu_stat_path: str) -> None:
    heartbeat = tmp_path / "hb"
    heartbeat.touch()
    recent = time.time() - 30
    os.utime(heartbeat, (recent, recent))
    assert _run(heartbeat_healthcheck_test(str(heartbeat), 45), gnu_stat_path) == 0


def test_missing_heartbeat_is_unhealthy(tmp_path: Path, gnu_stat_path: str) -> None:
    assert _run(heartbeat_healthcheck_test(str(tmp_path / "never-written"), 45), gnu_stat_path) != 0


def test_path_with_spaces_is_quoted(tmp_path: Path, gnu_stat_path: str) -> None:
    heartbeat = tmp_path / "a heartbeat"
    heartbeat.touch()
    assert _run(heartbeat_healthcheck_test(str(heartbeat), 45), gnu_stat_path) == 0


def test_the_command_starts_no_python() -> None:
    assert "python" not in " ".join(heartbeat_healthcheck_test("/tmp/hb", 45))


@pytest.mark.parametrize("path", ["relative/hb", "hb", ""])
def test_a_relative_path_is_rejected(path: str) -> None:
    with pytest.raises(ValueError, match="absolute"):
        heartbeat_healthcheck_test(path, 45)


@pytest.mark.parametrize("max_age", [0, -1, 1.5, True, "45"])
def test_a_bad_max_age_is_rejected(max_age: object) -> None:
    with pytest.raises(ValueError, match="max age"):
        heartbeat_healthcheck_test("/tmp/hb", max_age)  # type: ignore[arg-type]
