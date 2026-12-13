"""The backup monitor (.github/scripts/check_backups.py and backup-check.yml)."""

from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path
from types import ModuleType

import pytest
import yaml

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCRIPT = _REPO_ROOT / ".github" / "scripts" / "check_backups.py"
_APPS = ["one", "two"]
_ALL_GOOD = "OK one: backup is 2h old and reads back\nOK two: backup is 2h old and reads back\n"


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("check_backups", _SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


monitor = _load()


class World:
    """Stands in for ssh and gh."""

    def __init__(self) -> None:
        self.ssh: tuple[int, str, str] = (0, _ALL_GOOD, "")
        self.ssh_hangs = False
        self.open_issues: list[int] = []
        self.gh_calls: list[list[str]] = []
        self.remote_command = ""

    def run(self, command: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        if command[0] == "ssh":
            if self.ssh_hangs:
                raise subprocess.TimeoutExpired(command, 600)
            self.remote_command = command[-1]
            return subprocess.CompletedProcess(command, *self.ssh)
        assert command[0] == "gh", command
        self.gh_calls.append(command[1:])
        listing = command[1:3] == ["issue", "list"]
        out = json.dumps([{"number": n} for n in self.open_issues]) if listing else ""
        return subprocess.CompletedProcess(command, 0, out, "")

    def writes(self) -> list[list[str]]:
        return [call for call in self.gh_calls if call[:2] != ["issue", "list"]]


@pytest.fixture
def world(monkeypatch: pytest.MonkeyPatch) -> World:
    made = World()
    monkeypatch.setattr(monitor.subprocess, "run", made.run)
    monkeypatch.setattr(monitor, "expected_apps", lambda: list(_APPS))
    for name, value in {
        "SSH_HOST": "203.0.113.7", "SSH_USER": "someone", "SSH_PRIVATE_KEY": "key",
        "GITHUB_SERVER_URL": "https://github.com", "GITHUB_REPOSITORY": "o/r",
        "GITHUB_REPOSITORY_OWNER": "o", "GITHUB_RUN_ID": "1",
    }.items():
        monkeypatch.setenv(name, value)
    return made


def _body(call: list[str]) -> str:
    flag = "--body" if "--body" in call else "--comment"
    return call[call.index(flag) + 1]


@pytest.mark.skipif(os.name == "nt", reason="a bare `bash` on Windows can be WSL's")
def test_the_expected_apps_come_from_this_checkout() -> None:
    apps = monitor.expected_apps()

    assert "myjobhunter" in apps and "mypizzatracker" not in apps


def test_good_backups_touch_no_issue(world: World) -> None:
    assert monitor.main() == 0

    assert world.writes() == []
    assert world.remote_command == "sudo -n bash /srv/myfreeapps/infra/backup/check.sh one two"


def test_a_bad_backup_opens_one_issue(world: World) -> None:
    world.ssh = (1, "OK one: fine\nFAIL two: there is no backup at all\n", "ERROR: 1 of 2 apps\n")

    assert monitor.main() == 1

    [label, create] = world.writes()
    assert label[:2] == ["label", "create"]
    assert create[:2] == ["issue", "create"]
    assert "FAIL two: there is no backup at all" in _body(create)


def test_a_later_failure_comments_on_the_open_issue(world: World) -> None:
    world.ssh = (1, "FAIL one: old\nFAIL two: old\n", "")
    world.open_issues = [7]

    assert monitor.main() == 1

    [comment] = world.writes()
    assert comment[:3] == ["issue", "comment", "7"]


def test_a_good_run_closes_the_open_issue(world: World) -> None:
    world.open_issues = [7]

    assert monitor.main() == 0

    [close] = world.writes()
    assert close[:3] == ["issue", "close", "7"]


def test_an_unreachable_server_fails_without_publishing_its_address(world: World) -> None:
    world.ssh = (255, "", "ssh: connect to host 203.0.113.7 port 22: Connection timed out\n")

    assert monitor.main() == 1

    body = _body(world.writes()[-1])
    assert "could not be reached" in body
    assert "203.0.113.7" not in body


def test_a_hung_check_fails(world: World) -> None:
    world.ssh_hangs = True

    assert monitor.main() == 1

    assert "did not finish" in _body(world.writes()[-1])


@pytest.mark.parametrize("ssh", [
    (1, "", "sudo: a password is required\n"),
    (0, "", ""),
    (0, "OK one: fine\n", ""),
])
def test_a_check_that_did_not_vouch_for_every_app_fails(world: World, ssh: tuple[int, str, str]) -> None:
    world.ssh = ssh

    assert monitor.main() == 1

    assert "did not complete" in _body(world.writes()[-1])


def test_a_broken_monitor_still_raises_the_issue(world: World, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SSH_PRIVATE_KEY")

    with pytest.raises(KeyError):
        monitor.main()

    assert "check itself broke" in _body(world.writes()[-1])


def test_the_workflow_runs_daily_with_the_deploys_ssh_secrets() -> None:
    workflow = yaml.safe_load((_REPO_ROOT / ".github" / "workflows" / "backup-check.yml").read_text("utf-8"))
    # YAML reads the key `on` as true.
    assert workflow[True]["schedule"] == [{"cron": "23 11 * * *"}]
    job = workflow["jobs"]["check"]
    assert job["permissions"]["issues"] == "write"
    [step] = [step for step in job["steps"] if "check_backups.py" in step.get("run", "")]
    for name in ("SSH_HOST", "SSH_USER", "SSH_PRIVATE_KEY"):
        assert step["env"][name] == f"${{{{ secrets.{name} }}}}"
