"""The post-processor registry and runner, without a database or any generator."""
from __future__ import annotations

import logging
from unittest.mock import MagicMock

import pytest

from app.services.ingestion.chapter_post_process_context import (
    ChapterPostProcessContext,
)
from app.services.ingestion.chapter_post_processor import ChapterPostProcessor
from app.services.ingestion.chapter_post_processors import (
    CHAPTER_POST_PROCESSORS,
    run_chapter_post_processors,
)


@pytest.fixture
def ctx() -> ChapterPostProcessContext:
    context = ChapterPostProcessContext(
        db=MagicMock(), lineup=MagicMock(), chapter=MagicMock(), source=MagicMock(),
        video_meta=MagicMock(), video_path=MagicMock(), result=MagicMock(),
    )
    context.lineup.id = "lineup-1"
    context.source.id = "source-1"
    context.video_meta.video_id = "vid-1"
    context.chapter.start_seconds = 42
    return context


def test_registry_lists_the_generators_in_run_order():
    assert [p.label for p in CHAPTER_POST_PROCESSORS] == [
        "Clip generation",
        "Landing-clip generation",
        "Micro-clip generation",
        "Poster generation",
        "Technique extraction",
    ]


@pytest.mark.asyncio
async def test_a_new_generator_is_one_registry_entry(ctx: ChapterPostProcessContext):
    ran: list[str] = []

    async def new_generator(c: ChapterPostProcessContext) -> None:
        ran.append(f"new:{c.lineup.id}")

    await run_chapter_post_processors(
        ctx, (ChapterPostProcessor("New thing", new_generator),)
    )

    assert ran == ["new:lineup-1"]


@pytest.mark.asyncio
async def test_a_failing_generator_is_logged_and_does_not_stop_the_next(
    ctx: ChapterPostProcessContext, caplog: pytest.LogCaptureFixture
):
    ran: list[str] = []

    async def first(c: ChapterPostProcessContext) -> None:
        ran.append("first")

    async def broken(c: ChapterPostProcessContext) -> None:
        raise RuntimeError("boom")

    async def last(c: ChapterPostProcessContext) -> None:
        ran.append("last")

    with caplog.at_level(logging.WARNING):
        await run_chapter_post_processors(
            ctx,
            (
                ChapterPostProcessor("First", first),
                ChapterPostProcessor("Broken", broken),
                ChapterPostProcessor("Last", last),
            ),
        )

    assert ran == ["first", "last"]
    [record] = [r for r in caplog.records if r.levelno == logging.WARNING]
    assert record.getMessage() == (
        "Broken unexpected error (non-fatal): source_id=source-1 video_id=vid-1 "
        "chapter_start=42 lineup_id=lineup-1 error=boom"
    )
    assert record.exc_info is not None


@pytest.mark.asyncio
async def test_a_processor_can_hand_a_value_to_a_later_one(ctx: ChapterPostProcessContext):
    seen: list[object] = []

    async def producer(c: ChapterPostProcessContext) -> None:
        c.clip_result = MagicMock(name="clip")

    async def consumer(c: ChapterPostProcessContext) -> None:
        seen.append(c.clip_result)

    await run_chapter_post_processors(
        ctx,
        (ChapterPostProcessor("P", producer), ChapterPostProcessor("C", consumer)),
    )

    assert seen == [ctx.clip_result]
    assert ctx.clip_result is not None
