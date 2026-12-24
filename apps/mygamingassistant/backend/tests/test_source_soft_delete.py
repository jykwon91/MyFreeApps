"""Source soft-delete: deleted_at, filtered only in source_repo, and migration 0069's data steps.

The suite runs on the migrated schema (CI runs ``alembic upgrade head`` first),
so the migration's backfill SQL is run here against rows shaped like the old
``config_json['deleted']`` flag left them. The full upgrade / downgrade /
upgrade cycle was also run on a seeded throwaway Postgres.
"""
from __future__ import annotations

import importlib.util
import uuid
from datetime import datetime, timezone
from pathlib import Path
from types import ModuleType
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.source import Source
from app.repositories.game import source_repo
from app.services.ingestion import ingestion_orchestrator

MIGRATION_FILE = (
    Path(__file__).resolve().parent.parent / "alembic" / "versions" / "0069_source_deleted_at.py"
)


@pytest.fixture(scope="module")
def migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("source_deleted_at_0069", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def _source(db: AsyncSession, config_json: dict, *, deleted: bool = False) -> Source:
    src = Source(
        kind="youtube_playlist",
        config_json=config_json,
        deleted_at=datetime.now(timezone.utc) if deleted else None,
    )
    db.add(src)
    await db.flush()
    return src


async def test_deleted_sources_are_never_listed_or_fetched(db: AsyncSession) -> None:
    live = await _source(db, {"url": "https://www.youtube.com/playlist?list=PLlive"})
    gone = await _source(db, {"url": "https://www.youtube.com/playlist?list=PLgone"}, deleted=True)

    listed = {s.id for s in await source_repo.list_sources(db)}
    assert live.id in listed
    assert gone.id not in listed
    assert await source_repo.get_source(db, gone.id) is None
    assert (await source_repo.get_source(db, live.id)) is live
    assert (await source_repo.get_source(db, gone.id, include_deleted=True)) is gone


async def test_soft_delete_sets_deleted_at_once_and_leaves_config_alone(db: AsyncSession) -> None:
    config = {"url": "https://www.youtube.com/playlist?list=PLdel", "map_hint": "mirage"}
    src = await _source(db, dict(config))

    deleted = await source_repo.soft_delete_source(db, src.id)
    assert deleted is not None and deleted.deleted_at is not None
    first = deleted.deleted_at
    assert deleted.config_json == config

    again = await source_repo.soft_delete_source(db, src.id)
    assert again is not None and again.deleted_at == first
    assert await source_repo.soft_delete_source(db, uuid.uuid4()) is None


async def test_a_pack_import_never_brings_back_a_deleted_source(db: AsyncSession) -> None:
    src = await _source(db, {"url": "https://www.youtube.com/playlist?list=PLold"}, deleted=True)

    await source_repo.upsert_source(
        db, source_id=src.id, kind="youtube_playlist",
        config_json={"url": "https://www.youtube.com/playlist?list=PLnew"},
    )

    assert src.deleted_at is not None
    assert src.config_json["url"].endswith("PLnew")
    assert await source_repo.get_source(db, src.id) is None


async def test_a_deleted_source_is_not_synced(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    src = await _source(db, {"url": "https://www.youtube.com/playlist?list=PLsync"}, deleted=True)
    list_videos = AsyncMock(return_value=[])
    monkeypatch.setattr(ingestion_orchestrator, "list_videos", list_videos)

    stats = await ingestion_orchestrator.sync_source(src.id, db)

    list_videos.assert_not_awaited()
    assert stats.video_count == 0


async def _state(db: AsyncSession, source_id: uuid.UUID) -> tuple[bool, dict]:
    row = (
        await db.execute(select(Source.deleted_at, Source.config_json).where(Source.id == source_id))
    ).one()
    return row.deleted_at is not None, row.config_json


async def test_backfill_moves_the_flag_to_deleted_at_and_downgrade_restores_it(
    db: AsyncSession, migration: ModuleType,
) -> None:
    url = {"url": "https://www.youtube.com/playlist?list=PLbf"}
    flagged, truthy, unflagged, zero, zero_float, plain, empty = [
        (await _source(db, config)).id
        for config in (
            {**url, "deleted": True},
            {**url, "deleted": "yes"},
            {**url, "deleted": False},
            {**url, "deleted": 0},
            {**url, "deleted": 0.0},
            dict(url),
            {},
        )
    ]

    await db.execute(migration.BACKFILL_DELETED_AT_SQL)
    await db.execute(migration.DROP_DELETED_KEY_SQL)
    db.expire_all()

    assert await _state(db, flagged) == (True, url)
    assert await _state(db, truthy) == (True, url)
    assert await _state(db, unflagged) == (False, url)
    assert await _state(db, zero) == (False, url)
    assert await _state(db, zero_float) == (False, url)
    assert await _state(db, plain) == (False, url)
    assert await _state(db, empty) == (False, {})

    await db.execute(migration.RESTORE_DELETED_KEY_SQL)
    db.expire_all()

    assert await _state(db, flagged) == (True, {**url, "deleted": True})
    assert await _state(db, truthy) == (True, {**url, "deleted": True})
    for live in (unflagged, zero, zero_float, plain):
        assert await _state(db, live) == (False, url)
    assert await _state(db, empty) == (False, {})
