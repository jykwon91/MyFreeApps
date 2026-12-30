"""``python -m app.cli sweep-abandoned-frames``: an abandoned chapter's leftover objects, dry-run first."""
from __future__ import annotations

import asyncio
import sys
import uuid
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import delete as sql_delete
from sqlalchemy import event
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app import cli
from app.core.ingestion_ledger_constants import (
    ABANDONED_SWEEP_IDLE,
    OUTCOME_ABANDONED,
    OUTCOME_FAILED,
    OUTCOME_LINEUP,
)
from app.models.game.ingestion_chapter import IngestionChapter
from app.models.game.ingestion_video import IngestionVideo
from app.models.game.lineup import Lineup
from app.cli import sweep_abandoned_frames as sweep_command
from app.repositories.game import ingestion_ledger_repo
from app.services.ingestion import abandoned_frame_sweep

_LONG_AGO = datetime.now(timezone.utc) - ABANDONED_SWEEP_IDLE - timedelta(hours=1)
_PREFIX = "swp"
_REAL_IDLE_ABANDONED = ingestion_ledger_repo.idle_abandoned_chapters


@pytest.fixture(autouse=True)
def _only_this_tests_chapters():
    """A shared dev database may hold abandoned chapters of its own: the sweep sees only the ones these tests make.

    The real query still runs (its locks and ordering included); only its result is filtered.
    """

    async def _scoped(db: AsyncSession, *, idle_for: timedelta) -> list[tuple[str, int]]:
        rows = await _REAL_IDLE_ABANDONED(db, idle_for=idle_for)
        return [(video_id, start) for video_id, start in rows if video_id.startswith(_PREFIX)]

    with patch.object(ingestion_ledger_repo, "idle_abandoned_chapters", _scoped):
        yield


class _FakeStorage:
    """An in-memory bucket with the two calls the sweep makes; records what it deleted."""

    def __init__(self, keys: list[str], *, refuse: frozenset[str] = frozenset()) -> None:
        self.keys = set(keys)
        self.refuse = refuse
        self.delete_calls: list[list[str]] = []
        self.on_delete: Callable[[], None] = lambda: None

    def list_keys(self, prefix: str) -> list[str]:
        return sorted(key for key in self.keys if key.startswith(prefix))

    def delete_files(self, keys: list[str]) -> list[str]:
        self.on_delete()
        self.delete_calls.append(list(keys))
        failed = [key for key in keys if key in self.refuse]
        self.keys -= set(keys) - set(failed)
        return failed


def _video_id() -> str:
    return f"{_PREFIX}{uuid.uuid4().hex[:12]}"


async def _chapter(
    db: AsyncSession, video_id: str, start: int, outcome: str, *, updated_at: datetime = _LONG_AGO
) -> None:
    await db.execute(
        insert(IngestionVideo).values(youtube_video_id=video_id).on_conflict_do_nothing(index_elements=["youtube_video_id"])
    )
    db.add(IngestionChapter(
        youtube_video_id=video_id, chapter_start_seconds=start, outcome=outcome,
        claimed_at=updated_at, created_at=updated_at, updated_at=updated_at,
    ))
    await db.flush()


def _frames(video_id: str, start: int) -> list[str]:
    return [f"pending/{video_id}/{start}-stand.png", f"pending/{video_id}/{start}-aim.png"]


@pytest.mark.asyncio
async def test_a_dry_run_lists_the_abandoned_chapters_objects_and_deletes_nothing(db: AsyncSession) -> None:
    video_id = _video_id()
    await _chapter(db, video_id, 90, OUTCOME_ABANDONED)
    announced: list[str] = []
    storage = _FakeStorage(_frames(video_id, 90))

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=False, announce=announced.append)

    assert (result.chapters, result.keys, result.deleted, result.dry_run) == (1, sorted(_frames(video_id, 90)), 0, True)
    assert storage.delete_calls == [] and storage.keys == set(_frames(video_id, 90))
    assert announced == result.keys


@pytest.mark.asyncio
async def test_delete_removes_only_the_abandoned_chapters_own_objects(db: AsyncSession) -> None:
    video_id = _video_id()
    await _chapter(db, video_id, 9, OUTCOME_ABANDONED)
    await _chapter(db, video_id, 150, OUTCOME_LINEUP)
    await _chapter(db, video_id, 200, OUTCOME_FAILED)
    # 90's frames share a numeric prefix with the abandoned chapter 9: they must survive.
    kept = [*_frames(video_id, 90), *_frames(video_id, 150), *_frames(video_id, 200), "pending/other/9-stand.png"]
    announced: list[str] = []
    storage = _FakeStorage([*_frames(video_id, 9), f"pending/{video_id}/9-aim-micro.mp4", *kept])

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=True, announce=announced.append)

    assert (result.chapters, result.deleted, result.failed) == (1, 3, [])
    assert storage.keys == set(kept) and announced == result.keys and len(announced) == 3


@pytest.mark.asyncio
async def test_a_chapter_idle_for_less_than_the_window_is_left_alone(db: AsyncSession) -> None:
    video_id = _video_id()
    await _chapter(db, video_id, 90, OUTCOME_ABANDONED, updated_at=datetime.now(timezone.utc) - timedelta(hours=1))
    announced: list[str] = []
    storage = _FakeStorage(_frames(video_id, 90))

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=True, announce=announced.append)

    assert (result.chapters, storage.delete_calls) == (0, [])


@pytest.mark.asyncio
async def test_an_abandoned_chapter_some_lineup_names_is_left_alone(db: AsyncSession) -> None:
    video_id = _video_id()
    await _chapter(db, video_id, 90, OUTCOME_ABANDONED)
    db.add(Lineup(title="x", youtube_video_id=video_id, chapter_start_seconds=90, status="pending_review"))
    await db.flush()
    announced: list[str] = []
    storage = _FakeStorage(_frames(video_id, 90))

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=True, announce=announced.append)

    assert (result.chapters, storage.delete_calls) == (0, [])


@pytest.mark.asyncio
async def test_a_key_storage_refuses_to_delete_is_reported_not_counted(db: AsyncSession) -> None:
    video_id = _video_id()
    await _chapter(db, video_id, 90, OUTCOME_ABANDONED)
    stand, aim = f"pending/{video_id}/90-stand.png", f"pending/{video_id}/90-aim.png"
    announced: list[str] = []
    storage = _FakeStorage([stand, aim], refuse=frozenset({aim}))

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=True, announce=announced.append)

    assert (result.deleted, result.failed) == (1, [aim]) and storage.keys == {aim}
    assert "1 could not be deleted" in result.summary()


@pytest.mark.parametrize(("argv", "expected"), [([], False), (["--delete"], True)])
def test_the_command_defaults_to_a_dry_run(monkeypatch: pytest.MonkeyPatch, argv: list[str], expected: bool) -> None:
    seen: list[bool] = []

    async def fake(*, delete: bool) -> int:
        seen.append(delete)
        return 0

    monkeypatch.setattr(cli, "run_sweep_abandoned_frames", fake)
    monkeypatch.setattr(sys, "argv", ["app.cli", "sweep-abandoned-frames", *argv])

    with pytest.raises(SystemExit) as exit_info:
        cli.main()

    assert exit_info.value.code == 0 and seen == [expected]


@pytest.mark.parametrize("argv", [["--dry-run"], ["--delete", "x"], ["delete"], ["--del"], ["--delet"]])
def test_an_unknown_flag_never_deletes(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str], argv: list[str]
) -> None:
    async def fake(*, delete: bool) -> int:
        raise AssertionError("must not run")

    monkeypatch.setattr(cli, "run_sweep_abandoned_frames", fake)
    monkeypatch.setattr(sys, "argv", ["app.cli", "sweep-abandoned-frames", *argv])

    with pytest.raises(SystemExit) as exit_info:
        cli.main()

    assert exit_info.value.code != 0
    assert "Usage: python -m app.cli sweep-abandoned-frames [--delete]" in capsys.readouterr().out


@pytest_asyncio.fixture
async def committed_abandoned_chapter(db_engine):
    """One long-abandoned chapter in committed rows (the command and the lock test use real sessions)."""
    sessions = async_sessionmaker(db_engine, expire_on_commit=False)
    video_id = _video_id()
    async with sessions.begin() as setup:
        await _chapter(setup, video_id, 90, OUTCOME_ABANDONED)
    yield sessions, video_id
    async with sessions.begin() as cleanup:
        await cleanup.execute(sql_delete(IngestionVideo).where(IngestionVideo.youtube_video_id == video_id))


async def _run_command(sessions, storage: _FakeStorage, *, delete: bool) -> int:
    with patch.object(sweep_command, "AsyncSessionLocal", sessions), patch.object(
        sweep_command, "get_storage", return_value=storage
    ):
        return await sweep_command.run_sweep_abandoned_frames(delete=delete)


@pytest.mark.asyncio
async def test_the_command_prints_a_dry_run_and_exits_zero(committed_abandoned_chapter, capsys) -> None:
    sessions, video_id = committed_abandoned_chapter
    storage = _FakeStorage([f"pending/{video_id}/90-stand.png"])

    assert await _run_command(sessions, storage, delete=False) == 0

    assert capsys.readouterr().out.splitlines() == [
        f"  would delete pending/{video_id}/90-stand.png",
        "Dry run, nothing deleted: 1 object(s) of 1 abandoned chapter(s) would be deleted.",
    ]
    assert storage.delete_calls == []


@pytest.mark.asyncio
async def test_the_command_names_what_it_deletes_and_what_storage_refused(committed_abandoned_chapter, capsys) -> None:
    sessions, video_id = committed_abandoned_chapter
    stand, aim = f"pending/{video_id}/90-stand.png", f"pending/{video_id}/90-aim.png"
    storage = _FakeStorage([stand, aim], refuse=frozenset({aim}))

    assert await _run_command(sessions, storage, delete=True) == 1

    assert capsys.readouterr().out.splitlines() == [
        f"  deleting {aim}",
        f"  deleting {stand}",
        f"  FAILED {aim}",
        "Deleted 1 object(s) of 1 abandoned chapter(s); 1 could not be deleted.",
    ]


@pytest.mark.asyncio
async def test_the_command_exits_zero_when_every_delete_succeeds(committed_abandoned_chapter) -> None:
    sessions, video_id = committed_abandoned_chapter
    storage = _FakeStorage([f"pending/{video_id}/90-stand.png"])

    assert await _run_command(sessions, storage, delete=True) == 0
    assert storage.keys == set()


@pytest.mark.asyncio
async def test_the_command_announces_every_key_before_it_deletes_any(
    committed_abandoned_chapter, capsys: pytest.CaptureFixture[str]
) -> None:
    sessions, video_id = committed_abandoned_chapter
    storage = _FakeStorage([f"pending/{video_id}/90-stand.png", f"pending/{video_id}/90-aim.png"])
    announced_at_delete: list[int] = []
    storage.on_delete = lambda: announced_at_delete.append(capsys.readouterr().out.count("  deleting "))

    assert await _run_command(sessions, storage, delete=True) == 0

    assert announced_at_delete == [2]


@pytest.mark.asyncio
async def test_the_chapters_are_locked_in_key_order(db: AsyncSession) -> None:
    """Two sweeps (or a sweep and a reset) lock rows in one order, so they can't deadlock each other."""
    statements: list[str] = []

    def _capture(conn, cursor, statement, parameters, context, executemany) -> None:
        statements.append(statement)

    connection = db.get_bind()
    event.listen(connection, "before_cursor_execute", _capture)
    try:
        await _REAL_IDLE_ABANDONED(db, idle_for=ABANDONED_SWEEP_IDLE)
    finally:
        event.remove(connection, "before_cursor_execute", _capture)

    (sql,) = [sql for sql in statements if "FROM ingestion_chapter" in sql]
    assert "ORDER BY ingestion_chapter.youtube_video_id, ingestion_chapter.chapter_start_seconds" in sql
    assert sql.index("ORDER BY") < sql.index("FOR UPDATE")


@pytest.mark.asyncio
async def test_a_claim_waits_while_a_sweep_holds_the_chapter_then_finds_it_abandoned(
    committed_abandoned_chapter,
) -> None:
    sessions, video_id = committed_abandoned_chapter
    async with sessions() as sweeper, sessions() as syncing:
        assert (video_id, 90) in await ingestion_ledger_repo.idle_abandoned_chapters(
            sweeper, idle_for=ABANDONED_SWEEP_IDLE
        )
        claim = asyncio.create_task(ingestion_ledger_repo.claim_chapter(syncing, video_id, 90))
        with pytest.raises(TimeoutError):
            await asyncio.wait_for(asyncio.shield(claim), 0.5)

        await sweeper.commit()

        assert await asyncio.wait_for(claim, 5) is None  # abandoned stays abandoned; no sync takes it


@pytest.mark.asyncio
async def test_a_reset_waits_while_a_sweep_holds_the_chapter(committed_abandoned_chapter) -> None:
    """A reset can't land between the sweep's read and its delete."""
    sessions, video_id = committed_abandoned_chapter
    async with sessions() as sweeper, sessions() as operator:
        assert (video_id, 90) in await ingestion_ledger_repo.idle_abandoned_chapters(
            sweeper, idle_for=ABANDONED_SWEEP_IDLE
        )
        reset = asyncio.create_task(
            ingestion_ledger_repo.reset_abandoned_chapters(operator, video_id, start_seconds=90, now=_LONG_AGO)
        )
        with pytest.raises(TimeoutError):
            await asyncio.wait_for(asyncio.shield(reset), 0.5)

        await sweeper.commit()  # the sweep is done: the reset goes ahead

        assert await asyncio.wait_for(reset, 5) == 1
