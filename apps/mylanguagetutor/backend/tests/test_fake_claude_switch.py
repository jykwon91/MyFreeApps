"""APP_FAKE_CLAUDE: the real backend serving a scripted Claude, for the browser tests.

Booted in a subprocess, because the switch is read when ``app.main`` is imported.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
SERVED_CLIENT = (
    "import app.main; from app.services.tutor.claude_client import get_client; "
    "print(type(get_client()).__name__)"
)


def _boot(**env: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-c", SERVED_CLIENT],
        cwd=BACKEND,
        env={**os.environ, "PYTHONPATH": str(BACKEND), **env},
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )


def test_serves_the_scripted_fake_when_switched_on_in_development() -> None:
    result = _boot(APP_FAKE_CLAUDE="1", ENVIRONMENT="development")
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "FakeClaude"


def test_serves_the_real_client_by_default() -> None:
    result = _boot(APP_FAKE_CLAUDE="0", ANTHROPIC_API_KEY="sk-test-not-real")
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "AsyncAnthropic"


@pytest.mark.parametrize("environment", ["production", "staging"])
def test_refuses_to_boot_outside_development_or_test(environment: str) -> None:
    result = _boot(APP_FAKE_CLAUDE="1", ENVIRONMENT=environment)
    assert result.returncode != 0
    assert "APP_FAKE_CLAUDE must be off" in result.stderr


def test_refuses_to_boot_when_the_environment_was_never_set() -> None:
    env = {k: v for k, v in os.environ.items() if k != "ENVIRONMENT"}
    result = subprocess.run(
        [sys.executable, "-c", SERVED_CLIENT],
        cwd=BACKEND,
        env={**env, "PYTHONPATH": str(BACKEND), "APP_FAKE_CLAUDE": "1"},
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert result.returncode != 0
    assert "requires ENVIRONMENT to be explicitly set" in result.stderr
