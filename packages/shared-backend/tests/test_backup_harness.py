"""The backup harness never lets a runner that can't run the scripts pass by silence."""

from __future__ import annotations

import pytest

from tests import backup_harness


def _outcome() -> str:
    """What require_linux_userland did, as a value: pytest.raises can't tell a skip from a failure."""
    try:
        backup_harness.require_linux_userland()
    except pytest.skip.Exception:
        return "skipped"
    except pytest.fail.Exception:
        return "failed"
    return "returned"


def test_a_runner_without_the_server_userland_fails_in_ci(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(backup_harness, "script_path", lambda: None)
    monkeypatch.setenv("CI", "true")

    assert _outcome() == "failed"


def test_a_machine_without_the_server_userland_skips_with_the_reason(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(backup_harness, "script_path", lambda: None)
    monkeypatch.delenv("CI", raising=False)

    assert _outcome() == "skipped"


@pytest.mark.parametrize("ci", [None, "true"])
def test_a_machine_that_can_run_the_scripts_goes_on(monkeypatch: pytest.MonkeyPatch, ci: str | None) -> None:
    monkeypatch.setattr(backup_harness, "script_path", lambda: "/usr/bin")
    if ci is None:
        monkeypatch.delenv("CI", raising=False)
    else:
        monkeypatch.setenv("CI", ci)

    assert _outcome() == "returned"
