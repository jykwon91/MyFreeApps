"""The backup harness never lets a runner that can't run the scripts pass by silence."""

from __future__ import annotations

import pytest

from tests import backup_harness


def test_a_runner_without_the_server_userland_fails_in_ci(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(backup_harness, "script_path", lambda: None)
    monkeypatch.setenv("CI", "true")

    with pytest.raises(pytest.fail.Exception, match="bash 4\\+"):
        backup_harness.require_linux_userland()


def test_a_machine_without_the_server_userland_skips_with_the_reason(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(backup_harness, "script_path", lambda: None)
    monkeypatch.delenv("CI", raising=False)

    with pytest.raises(pytest.skip.Exception, match="GNU date"):
        backup_harness.require_linux_userland()


def test_this_runner_can_run_the_scripts_or_says_why_not() -> None:
    backup_harness.require_linux_userland()
