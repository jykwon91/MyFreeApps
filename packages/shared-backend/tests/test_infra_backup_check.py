"""infra/backup/check.sh: what counts as a good backup."""

from __future__ import annotations

import gzip
import os
import subprocess
from collections.abc import Iterator
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from tests.backup_harness import BackupServer, require_tools
from tests.postgres_test_url import postgres_test_url


@pytest.fixture
def server(tmp_path: Path) -> Iterator[BackupServer]:
    """An app with one good backup made by backup.sh."""
    url = postgres_test_url()
    require_tools(("pg_dump", "pg_restore", "psql"))
    made = BackupServer(tmp_path, url)
    made.create_database()
    try:
        made.migrate()
        # Files with an outside provider and no off-server copy: rclone isn't needed.
        (made.repo / "apps" / made.app / ".env").write_text("MINIO_ENDPOINT=account.r2.example.com\n")
        made.configure(BACKUP_REMOTE="none", BACKUP_PING_URL="none")
        done = made.run("backup.sh")
        assert done.returncode == 0, done.stdout + done.stderr
        yield made
    finally:
        made.drop_databases()


def _check(server: BackupServer, *more: str, **shim_env: str) -> subprocess.CompletedProcess[str]:
    return server.run("check.sh", *more, shim_env=shim_env)


def _assert_fails(server: BackupServer, reason: str, **shim_env: str) -> None:
    done = _check(server, **shim_env)

    assert done.returncode != 0, done.stdout
    [verdict] = done.stdout.splitlines()
    assert verdict.startswith(f"FAIL {server.app}: ")
    assert reason in verdict


def _dumped(server: BackupServer, age: timedelta) -> Path:
    """The app's one dump, renamed as if it had been taken ``age`` ago."""
    [dump] = server.dumps()
    stamp = (datetime.now(timezone.utc) - age).strftime("%Y%m%d_%H%M%S")
    return dump.rename(dump.with_name(f"{server.app}_{stamp}.dump"))


def test_a_recent_readable_backup_passes(server: BackupServer) -> None:
    _dumped(server, timedelta(hours=25))

    done = _check(server)

    assert done.returncode == 0, done.stdout + done.stderr
    assert done.stdout.splitlines() == [f"OK {server.app}: backup is 25h old and reads back"]


def test_the_check_changes_nothing(server: BackupServer) -> None:
    def snapshot() -> dict[str, tuple[int, int]]:
        return {
            path.relative_to(server.backups).as_posix(): (path.stat().st_size, path.stat().st_mtime_ns)
            for path in server.backups.rglob("*")
        }

    before = snapshot()

    assert _check(server).returncode == 0
    assert snapshot() == before
    assert server.databases() == [server.app]


def test_an_old_backup_fails(server: BackupServer) -> None:
    _dumped(server, timedelta(hours=27))

    _assert_fails(server, "27h old (limit 26h)")


def test_only_the_newest_backup_is_judged(server: BackupServer) -> None:
    [good] = server.dumps()
    old = good.with_name(f"{server.app}_20200101_000000.dump")
    old.write_bytes(b"junk")

    assert _check(server).returncode == 0


def test_an_empty_gzip_file_fails_as_too_small(server: BackupServer) -> None:
    """What MyBookkeeper's old cron wrote for months."""
    [dump] = server.dumps()
    dump.write_bytes(gzip.compress(b""))

    _assert_fails(server, "only 20 bytes")


def test_a_file_that_is_not_a_dump_fails(server: BackupServer) -> None:
    [dump] = server.dumps()
    dump.write_bytes(os.urandom(4096))

    _assert_fails(server, "does not read back")


def test_an_app_without_any_backup_fails(server: BackupServer) -> None:
    [dump] = server.dumps()
    dump.unlink()

    _assert_fails(server, "no backup at all")


def test_an_app_never_installed_fails(server: BackupServer) -> None:
    _assert_fails(server, "never turned on", TIMERS_OFF=f"myfreeapps-backup@{server.app}.timer")


def test_a_failed_last_run_fails_even_with_a_recent_backup(server: BackupServer) -> None:
    _assert_fails(server, "last backup run failed (exit-code)", UNIT_RESULT="exit-code")


def test_a_missing_config_is_reported_per_app(server: BackupServer) -> None:
    server.config.unlink()

    _assert_fails(server, "missing ")


def test_one_bad_app_does_not_hide_the_others(server: BackupServer) -> None:
    done = _check(server, "neverheardof", server.app)

    assert done.returncode != 0
    lines = done.stdout.splitlines()
    assert lines[0].startswith(f"OK {server.app}: ")
    assert lines[1].startswith("FAIL neverheardof: no such app")
