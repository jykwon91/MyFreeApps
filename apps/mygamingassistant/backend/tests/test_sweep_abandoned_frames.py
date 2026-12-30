"""``python -m app.cli sweep-abandoned-frames``: an abandoned chapter's leftover objects, dry-run first."""
from __future__ import annotations

import sys
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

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
from app.services.ingestion import abandoned_frame_sweep

_LONG_AGO = datetime.now(timezone.utc) - ABANDONED_SWEEP_IDLE - timedelta(hours=1)


class _FakeStorage:
    """An in-memory bucket with the two calls the sweep makes; records what it deleted."""

    def __init__(self, keys: list[str], *, refuse: frozenset[str] = frozenset()) -> None:
        self.keys = set(keys)
        self.refuse = refuse
        self.delete_calls: list[list[str]] = []

    def list_keys(self, prefix: str) -> list[str]:
        return sorted(key for key in self.keys if key.startswith(prefix))

    def delete_files(self, keys: list[str]) -> list[str]:
        self.delete_calls.append(list(keys))
        failed = [key for key in keys if key in self.refuse]
        self.keys -= set(keys) - set(failed)
        return failed


def _video_id() -> str:
    return f"swp{uuid.uuid4().hex[:12]}"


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
    storage = _FakeStorage(_frames(video_id, 90))

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=False)

    assert (result.chapters, result.keys, result.deleted, result.dry_run) == (1, sorted(_frames(video_id, 90)), 0, True)
    assert storage.delete_calls == [] and storage.keys == set(_frames(video_id, 90))


@pytest.mark.asyncio
async def test_delete_removes_only_the_abandoned_chapters_own_objects(db: AsyncSession) -> None:
    video_id = _video_id()
    await _chapter(db, video_id, 9, OUTCOME_ABANDONED)
    await _chapter(db, video_id, 150, OUTCOME_LINEUP)
    await _chapter(db, video_id, 200, OUTCOME_FAILED)
    # 90's frames share a numeric prefix with the abandoned chapter 9: they must survive.
    kept = [*_frames(video_id, 90), *_frames(video_id, 150), *_frames(video_id, 200), "pending/other/9-stand.png"]
    storage = _FakeStorage([*_frames(video_id, 9), f"pending/{video_id}/9-aim-micro.mp4", *kept])

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=True)

    assert (result.chapters, result.deleted, result.failed) == (1, 3, [])
    assert storage.keys == set(kept)


@pytest.mark.asyncio
async def test_a_chapter_idle_for_less_than_the_window_is_left_alone(db: AsyncSession) -> None:
    video_id = _video_id()
    await _chapter(db, video_id, 90, OUTCOME_ABANDONED, updated_at=datetime.now(timezone.utc) - timedelta(hours=1))
    storage = _FakeStorage(_frames(video_id, 90))

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=True)

    assert (result.chapters, storage.delete_calls) == (0, [])


@pytest.mark.asyncio
async def test_an_abandoned_chapter_some_lineup_names_is_left_alone(db: AsyncSession) -> None:
    video_id = _video_id()
    await _chapter(db, video_id, 90, OUTCOME_ABANDONED)
    db.add(Lineup(title="x", youtube_video_id=video_id, chapter_start_seconds=90, status="pending_review"))
    await db.flush()
    storage = _FakeStorage(_frames(video_id, 90))

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=True)

    assert (result.chapters, storage.delete_calls) == (0, [])


@pytest.mark.asyncio
async def test_a_key_storage_refuses_to_delete_is_reported_not_counted(db: AsyncSession) -> None:
    video_id = _video_id()
    await _chapter(db, video_id, 90, OUTCOME_ABANDONED)
    stand, aim = f"pending/{video_id}/90-stand.png", f"pending/{video_id}/90-aim.png"
    storage = _FakeStorage([stand, aim], refuse=frozenset({aim}))

    result = await abandoned_frame_sweep.sweep_abandoned_frames(db, storage, delete=True)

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


@pytest.mark.parametrize("argv", [["--dry-run"], ["--delete", "x"], ["delete"]])
def test_an_unknown_flag_never_deletes(monkeypatch: pytest.MonkeyPatch, argv: list[str]) -> None:
    async def fake(*, delete: bool) -> int:
        raise AssertionError("must not run")

    monkeypatch.setattr(cli, "run_sweep_abandoned_frames", fake)
    monkeypatch.setattr(sys, "argv", ["app.cli", "sweep-abandoned-frames", *argv])

    with pytest.raises(SystemExit) as exit_info:
        cli.main()

    assert exit_info.value.code != 0
