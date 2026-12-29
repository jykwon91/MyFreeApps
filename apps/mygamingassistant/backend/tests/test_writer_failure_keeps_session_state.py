"""A failed lifecycle, sync-stats or ledger write must not expire the sync's loaded objects.

Same contract as ``test_pane_write_failure_keeps_session_state``, for the writers that run
during a sync or around it. A whole-transaction ``db.rollback()`` expires the sync's ``Source``,
whose next read (``source.id``) raises ``MissingGreenlet``. Real Postgres; the failing write is
an over-long value the column rejects, a value JSON can't encode, or an id Postgres can't bind.
"""
from __future__ import annotations

from collections.abc import Awaitable, Callable
from datetime import datetime, timezone

import pytest
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ingestion_ledger_constants import OUTCOME_CLAIMED
from app.core.sync_counts import SyncCounts
from app.models.game.ingestion_chapter import IngestionChapter
from app.models.game.ingestion_video import IngestionVideo
from app.models.game.game import Game
from app.models.game.lineup import Lineup
from app.models.game.map import Map
from app.models.game.source import Source
from app.repositories.game import game_repo, ingestion_ledger_repo, lineup_repo, source_repo
from app.repositories.game.chapter_claim import ChapterClaim
from app.repositories.game.lineup.column_write import commit_lineup_columns

_TOO_LONG = "x" * 600  # past the 80-character technique column
_NOW = datetime(2026, 1, 1, tzinfo=timezone.utc)
_COUNTS = SyncCounts(video_count=1, chapter_count=1, error_count=0, skipped_count=0, abandoned_count=0)

Write = Callable[[AsyncSession, Source, Lineup], Awaitable[object]]


async def _hide_when_the_flush_fails(db: AsyncSession, source: Source, lineup: Lineup) -> object:
    async def broken_flush(*args: object, **kwargs: object) -> None:
        raise ConnectionError("the flush lost the connection")

    db.flush = broken_flush  # type: ignore[method-assign]
    return await lineup_repo.hide_lineup(db, lineup)


async def _ledger_claim(db: AsyncSession) -> ChapterClaim:
    db.add(IngestionVideo(youtube_video_id="writer-fail"))
    await db.flush()
    chapter = IngestionChapter(
        youtube_video_id="writer-fail", chapter_start_seconds=0, outcome=OUTCOME_CLAIMED, claimed_at=_NOW
    )
    db.add(chapter)
    await db.flush()
    return ChapterClaim(chapter_id=chapter.id, claimed_at=_NOW, attempt=1)


async def _seeded_map(db: AsyncSession) -> Map:
    game = Game(slug="writer-fail", name="Writer Fail", side_a_label="T", side_b_label="CT")
    db.add(game)
    await db.flush()
    map_obj = Map(game_id=game.id, slug="writer-fail-map", name="Writer Fail Map")
    db.add(map_obj)
    await db.commit()
    return map_obj


async def _set_minimap_to_a_too_long_key(db: AsyncSession, source: Source, lineup: Lineup) -> object:
    return await game_repo.set_minimap_url(db, map_obj=await _seeded_map(db), object_key=_TOO_LONG)


_FAILING_WRITES: dict[str, Write] = {
    "create": lambda db, source, lineup: lineup_repo.create_lineup(db, {"title": "t", "technique": _TOO_LONG}),
    "update": lambda db, source, lineup: lineup_repo.update_lineup(db, lineup, {"technique": _TOO_LONG}),
    "minimap": _set_minimap_to_a_too_long_key,
    "hide": _hide_when_the_flush_fails,
    "accept": lambda db, source, lineup: lineup_repo.accept_lineup(db, lineup, {"technique": _TOO_LONG}),
    "sync_stats": lambda db, source, lineup: source_repo.record_sync_stats(
        db, source, counts=_COUNTS, succeeded=True, errors=[object()]  # type: ignore[list-item]
    ),
    "ledger_write": lambda db, source, lineup: ingestion_ledger_repo.fail_chapter(
        db, ChapterClaim(chapter_id="not-a-uuid", claimed_at=_NOW, attempt=1)  # type: ignore[arg-type]
    ),
    "ledger_reset": lambda db, source, lineup: ingestion_ledger_repo.reset_abandoned_chapters(
        db, "writer-fail", start_seconds=10**12, now=_NOW  # past a 32-bit integer
    ),
}


@pytest.mark.asyncio
@pytest.mark.parametrize("write", _FAILING_WRITES.values(), ids=_FAILING_WRITES.keys())
async def test_a_failed_write_leaves_the_source_and_lineup_readable_and_raises(
    db: AsyncSession, write: Write
) -> None:
    source = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLx"})
    db.add(source)
    lineup = await lineup_repo.create_lineup(db, {"title": "writer", "status": "pending_review"})
    await db.commit()

    with pytest.raises(Exception):  # noqa: B017 - the driver's or SQLAlchemy's error, whichever the write hits
        await write(db, source, lineup)

    # What the next chapter and the sync's end read; an expired object raises MissingGreenlet here.
    assert (source.id, source.config_json, lineup.id, lineup.technique) == (
        source.id, {"url": "https://www.youtube.com/playlist?list=PLx"}, lineup.id, None,
    )


@pytest.mark.asyncio
async def test_a_failed_minimap_write_reloads_the_map_instead_of_keeping_the_rejected_key(
    db: AsyncSession,
) -> None:
    map_obj = await _seeded_map(db)

    with pytest.raises(Exception):  # noqa: B017
        await game_repo.set_minimap_url(db, map_obj=map_obj, object_key=_TOO_LONG)

    assert map_obj.minimap_url is None
    assert (await game_repo.set_minimap_url(db, map_obj=map_obj, object_key="maps/a.png")).minimap_url == "maps/a.png"


@pytest.mark.asyncio
async def test_a_failed_write_still_lets_a_later_one_commit(db: AsyncSession) -> None:
    lineup = await lineup_repo.create_lineup(db, {"title": "writer", "status": "pending_review"})
    await db.commit()

    with pytest.raises(Exception):  # noqa: B017
        await lineup_repo.update_lineup(db, lineup, {"technique": _TOO_LONG})
    await lineup_repo.update_lineup(db, lineup, {"technique": "Jumpthrow"})

    assert lineup.technique == "Jumpthrow"


@pytest.mark.asyncio
async def test_a_ledger_write_still_commits_after_a_failed_one(db: AsyncSession) -> None:
    claim = await _ledger_claim(db)
    with pytest.raises(Exception):  # noqa: B017
        await ingestion_ledger_repo.fail_chapter(
            db, ChapterClaim(chapter_id="not-a-uuid", claimed_at=_NOW, attempt=1)  # type: ignore[arg-type]
        )

    assert await ingestion_ledger_repo.fail_chapter(db, claim, count_attempt=False) == "failed"


@pytest.mark.asyncio
async def test_a_failed_reload_does_not_hide_the_write_error(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    lineup = await lineup_repo.create_lineup(db, {"title": "writer", "status": "pending_review"})
    await db.commit()

    async def broken_refresh(*args: object, **kwargs: object) -> None:
        raise ConnectionError("the reload lost the connection")

    monkeypatch.setattr(db, "refresh", broken_refresh)

    with pytest.raises(Exception) as raised:  # noqa: B017
        await commit_lineup_columns(db, lineup, technique=_TOO_LONG)

    assert not isinstance(raised.value, ConnectionError)
    assert isinstance(raised.value, DBAPIError)
