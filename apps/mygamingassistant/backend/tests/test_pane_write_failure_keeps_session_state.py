"""A failed best-effort pane write must not expire the sync's loaded objects.

The post-processors' repo writers commit one pane's columns on their own. A
whole-transaction ``db.rollback()`` on failure expired every object the session
had loaded, including the sync's ``Source``; its next read (``source.id``,
``config_json``) raised ``MissingGreenlet`` and aborted the sync. Real Postgres:
the failing write is an over-long value the column rejects.
"""
from __future__ import annotations

from collections.abc import Awaitable, Callable
from unittest.mock import MagicMock

import pytest
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.lineup import Lineup
from app.models.game.source import Source
from app.repositories.game import lineup_repo
from app.repositories.game.lineup.column_write import commit_lineup_columns
from app.services.ingestion.chapter_post_process_context import ChapterPostProcessContext
from app.services.ingestion.chapter_post_processor import ChapterPostProcessor
from app.services.ingestion.chapter_post_processors import run_chapter_post_processors

_TOO_LONG = "x" * 600  # past every pane column (String(500) and String(80))

_FAILING_WRITES: dict[str, Callable[[AsyncSession, Lineup], Awaitable[Lineup]]] = {
    "technique": lambda db, lineup: lineup_repo.set_technique(db, lineup, _TOO_LONG),
    "throw": lambda db, lineup: lineup_repo.set_clip_url_original(db, lineup, _TOO_LONG),
    "landing": lambda db, lineup: lineup_repo.set_landing_screenshot_url(db, lineup, _TOO_LONG),
    "stand": lambda db, lineup: lineup_repo.set_stand_screenshot_url(db, lineup, _TOO_LONG),
}


@pytest.mark.asyncio
@pytest.mark.parametrize("write", _FAILING_WRITES.values(), ids=_FAILING_WRITES.keys())
async def test_a_failed_pane_write_leaves_the_source_and_lineup_readable(
    db: AsyncSession, write: Callable[[AsyncSession, Lineup], Awaitable[Lineup]]
) -> None:
    source = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLx"})
    db.add(source)
    lineup = await lineup_repo.create_lineup(db, {"title": "pane write", "status": "pending_review"})
    await db.commit()
    seen: list[object] = []

    async def failing(ctx: ChapterPostProcessContext) -> None:
        await write(ctx.db, ctx.lineup)

    async def next_step(ctx: ChapterPostProcessContext) -> None:
        # What the next chapter and the sync's end read; an expired object raises MissingGreenlet here.
        seen.extend([ctx.source.id, ctx.source.config_json, ctx.lineup.id, ctx.lineup.technique])

    ctx = ChapterPostProcessContext(
        db=db, lineup=lineup, chapter=MagicMock(start_seconds=0), source=source,
        video_meta=MagicMock(video_id="v"), video_path=MagicMock(), result=MagicMock(),
    )
    await run_chapter_post_processors(
        ctx, (ChapterPostProcessor("Failing", failing), ChapterPostProcessor("Next", next_step))
    )

    assert seen == [source.id, source.config_json, lineup.id, None]


@pytest.mark.asyncio
async def test_a_failed_pane_write_raises_and_a_later_write_still_commits(db: AsyncSession) -> None:
    lineup = await lineup_repo.create_lineup(db, {"title": "pane write", "status": "pending_review"})
    await db.commit()

    with pytest.raises(DBAPIError):
        await lineup_repo.set_technique(db, lineup, _TOO_LONG)
    await lineup_repo.set_technique(db, lineup, "Jumpthrow")

    assert lineup.technique == "Jumpthrow"


@pytest.mark.asyncio
async def test_a_value_for_a_column_the_lineup_lacks_is_refused(db: AsyncSession) -> None:
    lineup = await lineup_repo.create_lineup(db, {"title": "pane write", "status": "pending_review"})

    with pytest.raises(ValueError, match="not_a_column"):
        await commit_lineup_columns(db, lineup, not_a_column=1)
