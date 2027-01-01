"""The shared backup and restore scripts in infra/backup/."""

from __future__ import annotations

import shutil
from collections.abc import Iterator
from pathlib import Path

import pytest

from tests.backup_harness import BUCKET, BackupServer, require_tools
from tests.postgres_test_url import postgres_test_url

OLD = "20200101_000000"


@pytest.fixture
def server(tmp_path: Path, request: pytest.FixtureRequest) -> Iterator[BackupServer]:
    url = postgres_test_url()
    require_tools()
    made = BackupServer(tmp_path, url, app_suffix=getattr(request, "param", ""))
    made.create_database()
    try:
        yield made
    finally:
        made.drop_databases()


@pytest.fixture
def migrated(server: BackupServer) -> BackupServer:
    server.migrate()
    (server.bucket / "user1").mkdir()
    (server.bucket / "user1" / "resume.pdf").write_bytes(b"%PDF resume")
    return server


def _backup(server: BackupServer) -> None:
    done = server.run("backup.sh")
    assert done.returncode == 0, done.stdout + done.stderr


def test_backup_keeps_a_verified_dump_and_the_files_here_and_off_the_server(migrated: BackupServer) -> None:
    _backup(migrated)

    [dump] = migrated.dumps()
    assert (migrated.offsite / migrated.app / "db" / dump.name).read_bytes() == dump.read_bytes()
    for root in (migrated.backups / migrated.app / "files", migrated.offsite / migrated.app / "files"):
        assert (root / "current" / "user1" / "resume.pdf").read_bytes() == b"%PDF resume"
    assert migrated.pings() == ["/start", ""]


def test_an_app_with_no_uploads_yet_backs_up(server: BackupServer) -> None:
    server.migrate()

    _backup(server)

    assert server.pings() == ["/start", ""]


def test_drill_restores_the_dump_and_changes_nothing(migrated: BackupServer) -> None:
    _backup(migrated)

    done = migrated.run("restore.sh", "drill")

    assert done.returncode == 0, done.stdout + done.stderr
    assert "2 tables, migration abc123" in done.stdout
    assert migrated.databases() == [migrated.app]


def test_replace_brings_back_the_dumps_data_and_keeps_the_old_database(migrated: BackupServer) -> None:
    _backup(migrated)
    migrated.sql("DELETE FROM notes; INSERT INTO notes VALUES ('written later')")

    done = migrated.run("restore.sh", "replace", migrated.dumps()[0].as_posix(), answer=f"{migrated.app}\n")

    assert done.returncode == 0, done.stdout + done.stderr
    assert migrated.sql("SELECT body FROM notes") == "kept"
    [previous] = [name for name in migrated.databases() if "_before_restore_" in name]
    assert migrated.sql("SELECT body FROM notes", previous) == "written later"
    calls = migrated.log.read_text()
    assert "docker stop cid-api cid-scheduler\n" in calls
    assert "docker start cid-api cid-scheduler\n" in calls
    # Migrated beside the live database, before anything can write to it.
    migration = calls.index(f"alembic upgrade head against postgresql+asyncpg://owner:pw@postgres/{migrated.app}_restore_")
    assert migration < calls.index("docker stop")


def test_replace_migrates_only_the_copy_through_the_migrate_service(migrated: BackupServer) -> None:
    _backup(migrated)

    done = migrated.run("restore.sh", "replace", migrated.dumps()[0].as_posix(), answer=f"{migrated.app}\n")

    assert done.returncode == 0, done.stderr
    calls = migrated.log.read_text().splitlines()
    [compose] = [line for line in calls if line.startswith("docker compose ")]
    assert f"apps/{migrated.app}/docker-compose.yml run --rm --no-deps --pull never " in compose
    # The image the api is running, so the copy gets that code's migrations.
    assert "compose with IMAGE_TAG=abc1234" in calls
    # One migration, of the copy: the image's entrypoint never ran against the live database.
    [migration] = [line for line in calls if line.startswith("alembic ")]
    assert f"owner:pw@postgres/{migrated.app}_restore_" in migration


def test_replace_needs_the_app_name_typed(migrated: BackupServer) -> None:
    _backup(migrated)

    done = migrated.run("restore.sh", "replace", migrated.dumps()[0].as_posix(), answer="yes\n")

    assert done.returncode != 0
    assert migrated.databases() == [migrated.app]
    assert "docker stop" not in migrated.log.read_text()


def test_a_damaged_dump_leaves_the_app_running_on_its_data(migrated: BackupServer) -> None:
    _backup(migrated)
    dump = migrated.dumps()[0]
    dump.write_bytes(dump.read_bytes()[:200])

    done = migrated.run("restore.sh", "replace", dump.as_posix(), answer=f"{migrated.app}\n")

    assert done.returncode != 0
    assert "pg_restore: error" in done.stderr
    assert migrated.sql("SELECT body FROM notes") == "kept"
    assert "docker stop" not in migrated.log.read_text()


def test_a_dump_that_does_not_migrate_leaves_the_app_on_its_data(migrated: BackupServer) -> None:
    _backup(migrated)
    migrated.sql("UPDATE notes SET body = 'written later'")

    done = migrated.run(
        "restore.sh", "replace", migrated.dumps()[0].as_posix(), answer=f"{migrated.app}\n", alembic_exit=1,
    )

    assert done.returncode != 0
    assert migrated.sql("SELECT body FROM notes") == "written later"
    assert "docker stop" not in migrated.log.read_text()


def test_restoring_files_leaves_newer_ones_alone(migrated: BackupServer) -> None:
    (migrated.bucket / "user1" / "cover.txt").write_text("cover")
    _backup(migrated)
    (migrated.bucket / "user1" / "cover.txt").unlink()
    (migrated.bucket / "user1" / "resume.pdf").write_bytes(b"%PDF rewritten since")

    done = migrated.run("restore.sh", "files")

    assert done.returncode == 0, done.stdout + done.stderr
    assert (migrated.bucket / "user1" / "cover.txt").read_text() == "cover"
    assert (migrated.bucket / "user1" / "resume.pdf").read_bytes() == b"%PDF rewritten since"


def _rebuild(server: BackupServer) -> None:
    """A new server: nothing local, an empty bucket, an empty but migrated database."""
    shutil.rmtree(server.backups)
    shutil.rmtree(server.bucket)
    server.bucket.mkdir()
    server.sql("DELETE FROM notes")


def test_a_rebuilt_server_cannot_overwrite_the_off_server_copy(migrated: BackupServer) -> None:
    _backup(migrated)
    _rebuild(migrated)

    done = migrated.run("backup.sh")

    assert done.returncode != 0
    assert "did not make" in done.stderr
    offsite = migrated.offsite / migrated.app
    assert (offsite / "files" / "current" / "user1" / "resume.pdf").exists()
    assert len(list((offsite / "db").iterdir())) == 1


def test_a_rebuilt_server_backs_up_again_once_restored(migrated: BackupServer) -> None:
    _backup(migrated)
    _rebuild(migrated)
    shutil.copytree(migrated.offsite / migrated.app, migrated.backups / migrated.app)

    replaced = migrated.run("restore.sh", "replace", migrated.dumps()[0].as_posix(), answer=f"{migrated.app}\n")
    assert replaced.returncode == 0, replaced.stderr
    files = migrated.run("restore.sh", "files")
    assert files.returncode == 0, files.stderr

    _backup(migrated)


@pytest.mark.parametrize("endpoint", ["172.18.0.2:9000", "http://127.0.0.1:9000", "minio:9000"])
def test_files_on_this_server_are_backed_up_however_minio_is_addressed(
    migrated: BackupServer, endpoint: str,
) -> None:
    (migrated.repo / "apps" / migrated.app / ".env").write_text(f"MINIO_ENDPOINT={endpoint}\n")

    _backup(migrated)

    assert (migrated.backups / migrated.app / "files" / "current" / "user1" / "resume.pdf").exists()


def test_deleted_files_are_kept_in_history_and_can_be_put_back(migrated: BackupServer) -> None:
    (migrated.bucket / "user1" / "cover.txt").write_text("cover")
    _backup(migrated)
    (migrated.bucket / "user1" / "resume.pdf").unlink()
    _backup(migrated)

    for root in (migrated.backups / migrated.app / "files", migrated.offsite / migrated.app / "files"):
        assert not (root / "current" / "user1" / "resume.pdf").exists()
        assert [p.name for p in (root / "history").rglob("resume.pdf")] == ["resume.pdf"]

    (migrated.bucket / "user1" / "cover.txt").unlink()
    done = migrated.run("restore.sh", "files")

    assert done.returncode == 0, done.stdout + done.stderr
    assert (migrated.bucket / "user1" / "cover.txt").read_text() == "cover"


# An app name ending in digits runs into the file's timestamp ("..._20200101_2026...").
@pytest.mark.parametrize("server", ["", "_20200101"], indirect=True, ids=["plain_name", "name_ending_in_a_date"])
def test_backups_past_retention_are_pruned_here_and_off_the_server(migrated: BackupServer) -> None:
    _backup(migrated)
    stale: list[Path] = []
    for root in (migrated.backups / migrated.app, migrated.offsite / migrated.app):
        dump = root / "db" / f"{migrated.app}_{OLD}.dump"
        history = root / "files" / "history" / OLD / "gone.pdf"
        for path in (dump, history):
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b"old")
        stale += [dump, history.parent]

    _backup(migrated)

    assert [path for path in stale if path.exists()] == []
    fresh = [dump.name for dump in migrated.dumps()]
    assert fresh != []
    assert [name for name in fresh if name.endswith(f"_{OLD}.dump")] == []
    offsite = migrated.offsite / migrated.app / "db"
    assert sorted(path.name for path in offsite.iterdir()) == fresh


def _assert_failed_visibly(server: BackupServer, returncode: int) -> None:
    assert returncode != 0
    assert server.pings() == ["/start", "/fail"]
    assert list((server.backups / server.app / "db").glob("*")) == []


def test_a_failed_dump_is_reported_and_leaves_no_file(server: BackupServer) -> None:
    server.sql(f"DROP DATABASE {server.app}", "postgres")

    done = server.run("backup.sh")

    _assert_failed_visibly(server, done.returncode)


def test_a_dump_without_the_apps_schema_is_a_failure(server: BackupServer) -> None:
    done = server.run("backup.sh")

    _assert_failed_visibly(server, done.returncode)
    assert "no migrated schema" in done.stderr


def test_an_empty_bucket_does_not_replace_a_mirror_that_had_files(migrated: BackupServer) -> None:
    _backup(migrated)
    (migrated.bucket / "user1" / "resume.pdf").unlink()

    done = migrated.run("backup.sh")

    assert done.returncode != 0
    assert migrated.pings()[-1] == "/fail"
    assert (migrated.backups / migrated.app / "files" / "current" / "user1" / "resume.pdf").exists()


def test_a_failed_off_server_copy_fails_the_run_and_prunes_nothing(migrated: BackupServer) -> None:
    old = migrated.backups / migrated.app / "db" / f"{migrated.app}_{OLD}.dump"
    old.parent.mkdir(parents=True)
    old.write_bytes(b"old")
    migrated.configure(BACKUP_REMOTE="no-such-remote:backups")

    done = migrated.run("backup.sh")

    assert done.returncode != 0
    assert migrated.pings() == ["/start", "/fail"]
    assert old.exists()


def test_files_with_an_outside_provider_leave_a_database_only_backup(migrated: BackupServer) -> None:
    env = migrated.repo / "apps" / migrated.app / ".env"
    env.write_text("MINIO_ENDPOINT=account.r2.cloudflarestorage.com\n")

    done = migrated.run("backup.sh")

    assert done.returncode == 0, done.stderr
    assert "only the database is backed up" in done.stderr
    assert not (migrated.backups / migrated.app / "files").exists()


def test_a_missing_bucket_name_fails_the_run(migrated: BackupServer) -> None:
    (migrated.repo / "apps" / migrated.app / "backend" / ".env.docker").write_text("")

    done = migrated.run("backup.sh")

    assert done.returncode != 0
    assert f"MINIO_BUCKET is not set for {migrated.app}" in done.stderr
    assert migrated.pings() == ["/start", "/fail"]
    assert BUCKET not in done.stdout


def test_without_a_ping_url_nothing_is_pinged(migrated: BackupServer) -> None:
    migrated.configure(BACKUP_PING_URL="none")

    _backup(migrated)

    assert "ping " not in migrated.log.read_text()


@pytest.mark.parametrize("setting", ["BACKUP_REMOTE", "BACKUP_PING_URL"])
def test_backup_refuses_to_run_half_configured(server: BackupServer, setting: str) -> None:
    server.configure(**{setting: ""})

    done = server.run("backup.sh")

    assert done.returncode != 0
    assert f"{setting} is not set" in done.stderr
