"""Host Caddy: sites managed on the server, and what the public log may show.

infra/Caddyfile imports site files that live only on the server, and
deploy-landing.yml installs it with infra/sync-host-caddyfile.sh. These tests
hold that the import is valid with no such files, that a deploy never changes
them, and that nothing about them reaches a GitHub Actions log (it is public).

The sync script runs for real against a temporary directory, with a stub
``caddy`` on PATH. Every outside-site name here is made up.
"""
from __future__ import annotations

import os
import re
import shutil
import stat
import subprocess
import sys
from pathlib import Path

import pytest
import yaml

# tests/ -> shared-backend/ -> packages/ -> repo/
_REPO_ROOT = Path(__file__).resolve().parents[3]
_CADDYFILE = _REPO_ROOT / "infra" / "Caddyfile"
_SCRIPT = _REPO_ROOT / "infra" / "sync-host-caddyfile.sh"
_WORKFLOWS_DIR = _REPO_ROOT / ".github" / "workflows"

_IMPORT_PATTERN = "/etc/caddy/sites.d/*.caddy"
_SITES_DIR = "/etc/caddy/sites.d"
_INSTALLED = "/etc/caddy/Caddyfile"
_LOG = "/var/log/myfreeapps-caddy-sync.log"
_SERVICE_USER = "caddy"

_REPO_CONFIG = "repo.example.test {\n}\n"
_OLD_CONFIG = "old.example.test {\n}\n"

_SITE_FILE_NAME = "placeholder-site.caddy"
_SITE_FILE_BODY = "outside.example.test {\n    reverse_proxy 127.0.0.1:1\n}\n"
# What the stub caddy prints, shaped like real validate/reload output.
_CADDY_STDOUT = f"enabling automatic TLS for outside.example.test ({_SITE_FILE_NAME}:1)"
_CADDY_STDERR = "Error: ambiguous site definition: outside.example.test"
_MUST_NOT_PRINT = ("outside.example.test", _SITE_FILE_NAME, "reverse_proxy")

# `runuser -u caddy -- cmd` can't switch users in a test, so the stub runs the
# command with STUB_AS_USER set and answers `test -r D -a -x D` the way the
# kernel would for "other": from the world-read and world-search mode bits.
_RUNUSER_STUB = """#!/usr/bin/env bash
[ "$1" = "-u" ] && [ "$3" = "--" ] || exit 2
user="$2"
shift 3
if [ "$user" != "caddy" ] || [ -n "${STUB_NO_SERVICE_USER:-}" ]; then
  echo "runuser: user $user does not exist" >&2
  exit 1
fi
export STUB_AS_USER="$user"
if [ "$1" = "test" ]; then
  [ -d "$3" ] && find "$3" -maxdepth 0 -perm -005 | grep -q .
  exit $?
fi
exec "$@"
"""

# Stands in for caddy. Run as the service user it fails on anything that user
# couldn't read; run as root (the bug) it would pass.
_CADDY_STUB = f"""#!/usr/bin/env bash
echo "$1 ${{STUB_AS_USER:-root}} $3" >> "$STUB_CALLS"
echo '{_CADDY_STDOUT}'
echo '{_CADDY_STDERR}' >&2
unreadable_by_service_user() {{ ! find "$1" -maxdepth 0 -perm -004 | grep -q .; }}
if [ "${{STUB_AS_USER:-}}" = "caddy" ]; then
  if unreadable_by_service_user "$3"; then exit 1; fi
  for site in "$STUB_SITES_DIR"/*.caddy; do
    if [ -e "$site" ] && unreadable_by_service_user "$site"; then exit 1; fi
  done
fi
if [ "$1" = "${{STUB_FAIL:-}}" ]; then exit 7; fi
"""


def test_host_caddyfile_imports_server_managed_sites() -> None:
    """One absolute, single-wildcard import. Caddy accepts a wildcard that
    matches nothing (empty or missing directory) but rejects a missing literal
    path; a relative one would resolve differently for a copy validated
    elsewhere than in /etc/caddy."""
    imports = [
        line for line in _CADDYFILE.read_text(encoding="utf-8").splitlines()
        if line.lstrip().startswith("import ")
    ]
    assert imports == [f"import {_IMPORT_PATTERN}"], (
        f"infra/Caddyfile must have exactly one top-level `import {_IMPORT_PATTERN}`; got {imports}"
    )


def test_sync_script_creates_the_imported_directory() -> None:
    assert f"\nSITES_DIR={_SITES_DIR}\n" in _SCRIPT.read_text(encoding="utf-8")
    assert _IMPORT_PATTERN == f"{_SITES_DIR}/*.caddy"


class _Host:
    """A temporary stand-in for the server: /etc/caddy, the log and PATH."""

    def __init__(self, root: Path) -> None:
        self.caddy_dir = root / "etc" / "caddy"
        self.sites_dir = self.caddy_dir / "sites.d"
        self.installed = self.caddy_dir / "Caddyfile"
        self.log = root / "log" / "caddy-sync.log"
        self.calls = root / "calls"
        self.caddy_dir.mkdir(parents=True)
        self.log.parent.mkdir()
        self.installed.write_text(_OLD_CONFIG, encoding="utf-8")

        script = _SCRIPT.read_text(encoding="utf-8")
        # Refuse to run if the script names a system path this stand-in doesn't redirect.
        code = "\n".join(line for line in script.splitlines() if not line.lstrip().startswith("#"))
        named = set(re.findall(r"(?<![\w.])/(?:etc|var|srv|usr|root|home|opt)\b[\w./-]*", code))
        assert named <= {_SITES_DIR, _INSTALLED, _LOG}, f"unredirected paths in the sync script: {named}"

        checkout = root / "checkout" / "infra"
        checkout.mkdir(parents=True)
        (checkout / "Caddyfile").write_text(_REPO_CONFIG, encoding="utf-8")
        self.script = checkout / "sync-host-caddyfile.sh"
        self.script.write_text(
            script.replace(_LOG, str(self.log)).replace("/etc/caddy", str(self.caddy_dir)),
            encoding="utf-8",
            newline="\n",
        )

        bin_dir = root / "bin"
        bin_dir.mkdir()
        for name, body in (("caddy", _CADDY_STUB), ("runuser", _RUNUSER_STUB)):
            stub = bin_dir / name
            stub.write_text(body, encoding="utf-8", newline="\n")
            stub.chmod(0o755)
        self.path = f"{bin_dir}{os.pathsep}{os.environ['PATH']}"

    def add_site_file(self) -> Path:
        self.sites_dir.mkdir()
        site = self.sites_dir / _SITE_FILE_NAME
        site.write_text(_SITE_FILE_BODY, encoding="utf-8")
        return site

    def sync(self, *, fail: str = "", no_service_user: bool = False) -> subprocess.CompletedProcess[str]:
        env = {
            **os.environ,
            "PATH": self.path,
            "STUB_CALLS": str(self.calls),
            "STUB_SITES_DIR": str(self.sites_dir),
            "STUB_FAIL": fail,
            "STUB_NO_SERVICE_USER": "1" if no_service_user else "",
        }
        # A strict umask, so the modes the script depends on must be explicit.
        return subprocess.run(
            ["bash", "-c", 'umask 077; exec bash "$0"', str(self.script)],
            env=env, capture_output=True, text=True, timeout=60,
        )

    def caddy_calls(self) -> list[str]:
        """The caddy commands that ran, as "<command> <user>"."""
        if not self.calls.exists():
            return []
        return [" ".join(line.split()[:2]) for line in self.calls.read_text().splitlines()]

    def staged_configs(self) -> list[Path]:
        """The config path each caddy command was given."""
        return [Path(line.split()[2]) for line in self.calls.read_text().splitlines()]

    def leftovers(self) -> list[str]:
        return sorted(p.name for p in self.caddy_dir.iterdir() if p.name not in ("Caddyfile", "sites.d"))


def _snapshot(directory: Path) -> dict[str, tuple[bytes, int, int]]:
    return {
        path.name: (path.read_bytes(), path.stat().st_mode, path.stat().st_mtime_ns)
        for path in sorted(directory.iterdir())
    }


@pytest.fixture
def host(tmp_path: Path) -> _Host:
    if sys.platform == "win32" or shutil.which("bash") is None:
        pytest.skip("the sync script runs on the Linux server; needs a POSIX bash")
    return _Host(tmp_path)


class TestSyncScript:
    def test_creates_a_readable_sites_directory_and_installs_as_the_service_user(self, host: _Host) -> None:
        result = host.sync()
        assert result.returncode == 0, result.stdout + result.stderr
        assert stat.S_IMODE(host.sites_dir.stat().st_mode) == 0o755
        assert host.caddy_calls() == ["validate caddy", "reload caddy"]
        assert host.installed.read_text(encoding="utf-8") == _REPO_CONFIG
        assert stat.S_IMODE(host.installed.stat().st_mode) & 0o004, "the service user must be able to read it"
        assert host.leftovers() == []

    def test_validates_a_copy_staged_beside_the_installed_file(self, host: _Host) -> None:
        """The service user may not be able to enter the checkout, and the move
        into place must be a rename within one directory."""
        host.sync()
        validated, reloaded = host.staged_configs()
        assert validated.parent == host.caddy_dir and validated != host.installed
        assert reloaded == host.installed

    def test_creates_the_directory_when_the_config_is_unchanged(self, host: _Host) -> None:
        host.installed.write_text(_REPO_CONFIG, encoding="utf-8")
        result = host.sync()
        assert result.returncode == 0, result.stdout + result.stderr
        assert host.sites_dir.is_dir()
        assert host.caddy_calls() == []

    def test_installs_when_there_is_no_installed_config(self, host: _Host) -> None:
        host.installed.unlink()
        result = host.sync()
        assert result.returncode == 0, result.stdout + result.stderr
        assert host.installed.read_text(encoding="utf-8") == _REPO_CONFIG

    @pytest.mark.parametrize("fail", ["", "validate", "reload"], ids=["success", "validate-fails", "reload-fails"])
    def test_never_changes_the_server_managed_files(self, host: _Host, fail: str) -> None:
        host.add_site_file()
        host.sites_dir.chmod(0o775)
        before = _snapshot(host.sites_dir)
        host.sync(fail=fail)
        assert _snapshot(host.sites_dir) == before
        assert stat.S_IMODE(host.sites_dir.stat().st_mode) == 0o775, "an existing directory keeps its mode"

    @pytest.mark.parametrize("fail", ["", "validate", "reload"], ids=["success", "validate-fails", "reload-fails"])
    def test_prints_nothing_caddy_says(self, host: _Host, fail: str) -> None:
        host.add_site_file()
        result = host.sync(fail=fail)
        printed = result.stdout + result.stderr
        for secret in _MUST_NOT_PRINT:
            assert secret not in printed, f"{secret!r} reached the public log:\n{printed}"
        # Withheld from the log, but kept on the server for the operator, readable only by its owner.
        logged = host.log.read_text(encoding="utf-8")
        assert _CADDY_STDOUT in logged and _CADDY_STDERR in logged
        assert stat.S_IMODE(host.log.stat().st_mode) == 0o600

    def test_invalid_config_fails_loudly_and_installs_nothing(self, host: _Host) -> None:
        result = host.sync(fail="validate")
        assert result.returncode == 7
        assert "::error::caddy validate failed with exit code 7" in result.stderr
        assert str(host.log) in result.stderr, "the message must say where to look on the server"
        assert host.caddy_calls() == ["validate caddy"]
        assert host.installed.read_text(encoding="utf-8") == _OLD_CONFIG
        assert host.leftovers() == []

    def test_site_file_only_root_can_read_fails_the_deploy(self, host: _Host) -> None:
        """Root reads it, so a root-run validate would pass and host Caddy would
        then fail to start on the next restart."""
        host.add_site_file().chmod(0o600)
        result = host.sync()
        assert result.returncode == 1
        assert host.caddy_calls() == ["validate caddy"]
        assert host.installed.read_text(encoding="utf-8") == _OLD_CONFIG
        assert host.leftovers() == []
        assert "server-managed site file may be the cause" in result.stderr
        for secret in _MUST_NOT_PRINT:
            assert secret not in result.stdout + result.stderr

    def test_sites_directory_the_service_user_cannot_enter_fails_before_caddy_runs(self, host: _Host) -> None:
        host.add_site_file()
        host.sites_dir.chmod(0o700)
        result = host.sync()
        assert result.returncode == 1
        assert "::error::The 'caddy' service user cannot read and enter" in result.stderr
        assert host.caddy_calls() == []
        assert host.installed.read_text(encoding="utf-8") == _OLD_CONFIG
        assert host.leftovers() == []
        for secret in _MUST_NOT_PRINT:
            assert secret not in result.stdout + result.stderr
        assert stat.S_IMODE(host.sites_dir.stat().st_mode) == 0o700, "the directory is the operator's to fix"

    def test_missing_service_user_fails_before_anything_changes(self, host: _Host) -> None:
        result = host.sync(no_service_user=True)
        assert result.returncode == 1
        assert "service user" in result.stderr and "Nothing was changed" in result.stderr
        assert host.caddy_calls() == []
        assert host.installed.read_text(encoding="utf-8") == _OLD_CONFIG

    def test_failed_reload_is_urgent_and_restores_the_config_so_a_rerun_retries(self, host: _Host) -> None:
        result = host.sync(fail="reload")
        assert result.returncode == 7
        assert "::error::caddy reload failed with exit code 7" in result.stderr
        assert "server-managed site file may be the cause" in result.stderr
        assert "may not start on restart" in result.stderr and "URGENT" in result.stderr
        assert host.installed.read_text(encoding="utf-8") == _OLD_CONFIG
        assert host.leftovers() == []

        rerun = host.sync()
        assert rerun.returncode == 0, rerun.stdout + rerun.stderr
        assert host.caddy_calls() == ["validate caddy", "reload caddy", "validate caddy", "reload caddy"]
        assert host.installed.read_text(encoding="utf-8") == _REPO_CONFIG

    def test_failed_reload_with_no_previous_config_removes_the_new_one(self, host: _Host) -> None:
        host.installed.unlink()
        result = host.sync(fail="reload")
        assert result.returncode == 7
        assert not host.installed.exists()
        assert host.leftovers() == []


def _server_script_lines() -> list[tuple[str, str]]:
    """(workflow, line) for every command any workflow runs on the server over
    SSH, comments dropped."""
    lines: list[tuple[str, str]] = []
    for path in sorted(_WORKFLOWS_DIR.glob("*.yml")):
        workflow = yaml.safe_load(path.read_text(encoding="utf-8"))
        for job in (workflow.get("jobs") or {}).values():
            for step in job.get("steps") or []:
                if not step.get("uses", "").startswith("appleboy/ssh-action@"):
                    continue
                for raw in step["with"]["script"].splitlines():
                    line = raw.strip()
                    if line and not line.startswith("#"):
                        lines.append((path.name, line))
    return lines


def _executed_text(line: str) -> str:
    """The part of a line that runs. A command line is all of it. A message line
    (`echo`, `printf`) only runs what is inside a `$(...)` or backticks, so from
    the first one to the end of the line; text before it is just text."""
    if not re.match(r"(echo|printf)\s", line):
        return line
    start = min((i for i in (line.find("$("), line.find("`")) if i != -1), default=len(line))
    return line[start:]


# Commands whose output describes the whole server, so it can name sites and
# stacks this repo doesn't manage.
_DESCRIBES_THE_SERVER = re.compile(
    r"\bjournalctl\b"
    r"|\bsystemctl\s+status\b"
    r"|\bcaddy\s+(adapt|validate|reload|run|start|environ|fmt)\b"
    r"|\bdocker\s+(ps|images|image\s+ls|container\s+ls|volume\s+ls|network\s+ls|compose\s+ls|system\s+df)\b"
    r"|\b(ss|netstat|lsof)\s+-"
)
_SERVER_WIDE_PRUNE = re.compile(r"\bdocker\s+(image|container|volume|network|system|builder)\s+prune\b")


class TestPublicDeployLogs:
    @pytest.mark.parametrize(
        "line",
        [
            "journalctl -u caddy --since -10min",
            'echo "$(docker ps)"',
            'echo "up: $(ss -tlnp)"',
            "echo `journalctl -u caddy`",
            "printf '%s' \"$(docker images)\"",
            "docker ps -a",
        ],
    )
    def test_guard_catches_commands_that_print_the_server(self, line: str) -> None:
        assert _DESCRIBES_THE_SERVER.search(_executed_text(line))

    @pytest.mark.parametrize(
        "line",
        [
            "echo \"::error::Check 'journalctl -u caddy --since -10min' for ACME errors\"",
            'echo "sha=$GITHUB_SHA" >> "$GITHUB_OUTPUT"',
            "sudo bash infra/sync-host-caddyfile.sh",
            'STATUS=$(docker inspect --format x "$(app_compose ps -q scheduler)" 2>/dev/null || echo missing)',
            "app_compose logs api --tail=50",
        ],
    )
    def test_guard_allows_plain_messages_and_own_app_commands(self, line: str) -> None:
        assert not _DESCRIBES_THE_SERVER.search(_executed_text(line))

    def test_no_server_script_describes_the_server(self) -> None:
        lines = _server_script_lines()
        assert lines, "found no SSH scripts to check"
        found = [(w, line) for w, line in lines if _DESCRIBES_THE_SERVER.search(_executed_text(line))]
        assert not found, f"These print server-wide details into a public log: {found}"

    def test_server_wide_prunes_discard_their_output(self) -> None:
        prunes = [(w, line) for w, line in _server_script_lines() if _SERVER_WIDE_PRUNE.search(_executed_text(line))]
        assert prunes, "found no prune commands to check"
        loud = [(w, line) for w, line in prunes if " > /dev/null 2>&1 || echo \"::warning::" not in line]
        assert not loud, (
            "A server-wide prune names every image it removes. Discard its output and warn "
            f"generically on failure: {loud}"
        )
