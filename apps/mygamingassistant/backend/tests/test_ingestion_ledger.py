"""Per-chapter ingestion dedup: the ``ingestion_video`` / ``ingestion_chapter`` ledger.

A sync claims each chapter before working on it (one sync per chapter across
sources), finishes the claim with the lineup insert, and marks the video
complete only when every chapter is done, so a stopped video resumes. yt-dlp,
ffmpeg and MinIO are mocked; the database is real.
"""
from __future__ import annotations

import asyncio
import logging
import re
import uuid
from collections.abc import Iterator
from contextlib import ExitStack, contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import anthropic
import httpx
import pytest
import pytest_asyncio
from sqlalchemy import delete, event, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.ingestion_ledger_constants import (
    CLAIM_LEASE,
    MAX_CHAPTER_ATTEMPTS,
    OUTCOME_ABANDONED,
    OUTCOME_CLAIMED,
    OUTCOME_FAILED,
    OUTCOME_LINEUP,
    OUTCOME_SKIPPED,
)
from app.models.game.ingestion_chapter import IngestionChapter
from app.models.game.ingestion_video import IngestionVideo
from app.models.game.game import Game
from app.models.game.lineup import Lineup
from app.models.game.map import Map
from app.models.game.map_zone import MapZone
from app.models.game.source import Source
from app.models.game.utility_type import UtilityType
from app.repositories.game import ingestion_ledger_repo
from app.repositories.game.chapter_claim_lost_error import ChapterClaimLostError
from app.repositories.game.lineup.lifecycle import upsert_imported_lineup
from app.services.classification import classifier_access
from app.services.classification.classification_result import ClassificationResult
from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.ingestion import ingestion_ledger
from app.services.ingestion.chapter_outcome import ChapterOutcome
from app.services.ingestion.chapter_run import ChapterRun
from app.services.game.ingestion_lineup_mapper import ingestion_lineup_fields
from app.services.game.sync_job_superseded import SyncJobSuperseded
from app.services.ingestion import ingestion_orchestrator
from app.services.ingestion.frame_extractor import FrameExtractionError
from app.services.ingestion.youtube_fetcher import VideoMeta

from async_anthropic_mock import CLASSIFIER_CALL_PATCH, async_anthropic_client

_FRAMES = [b"\x89PNG\r\n\x1a\n"] * 5
_ORCH = "app.services.ingestion.ingestion_orchestrator"


def _video(video_id: str) -> VideoMeta:
    return VideoMeta(
        video_id=video_id,
        title="Lineups",
        description="",
        duration=300,
        published_at="20260101",
        channel_name="TestCreator",
        url=f"https://www.youtube.com/watch?v={video_id}",
        chapters=[
            {"start_time": 0, "end_time": 90, "title": "A-site from CT"},
            {"start_time": 90, "end_time": 200, "title": "B-site default"},
        ],
    )


def _video_id() -> str:
    return f"led{uuid.uuid4().hex[:12]}"


@contextmanager
def _mocked_sync(video: VideoMeta, tmp_path: Path, *, extract: object) -> Iterator[MagicMock]:
    """yt-dlp lists and fetches ``video``; ``extract`` stands in for ffmpeg. Yields the download mock."""
    async def _download(video_id: str, download_dir: Path) -> Path:
        path = tmp_path / f"{uuid.uuid4().hex}.mp4"
        path.write_bytes(b"fake video")
        return path

    storage = MagicMock()
    storage.bucket = "mygamingassistant-screenshots"
    with ExitStack() as stack:
        stack.enter_context(patch(f"{_ORCH}.list_videos", new_callable=AsyncMock, return_value=[video]))
        stack.enter_context(patch(f"{_ORCH}.fetch_video_detail", new_callable=AsyncMock, return_value=video))
        download = stack.enter_context(patch(f"{_ORCH}.download_video", side_effect=_download))
        stack.enter_context(patch(f"{_ORCH}.extract_frames", side_effect=extract))
        stack.enter_context(patch(f"{_ORCH}.get_storage", return_value=storage))
        settings = stack.enter_context(patch.object(ingestion_orchestrator, "settings"))
        settings.ingestion_download_dir = str(tmp_path)
        settings.enable_classifier = False
        yield download


async def _frames(video_path: Path, timestamps: list[float]) -> list[bytes]:
    return list(_FRAMES)


async def _lineup_starts(db: AsyncSession, video_id: str) -> list[int]:
    rows = await db.execute(
        select(Lineup.chapter_start_seconds).where(Lineup.youtube_video_id == video_id)
    )
    return sorted(rows.scalars().all())


async def _ledger(db: AsyncSession, video_id: str) -> tuple[bool, dict[int, str]]:
    completion = await ingestion_ledger_repo.video_completion(db, [video_id])
    rows = await db.execute(
        select(IngestionChapter.chapter_start_seconds, IngestionChapter.outcome).where(
            IngestionChapter.youtube_video_id == video_id
        )
    )
    return completion.get(video_id, False), dict(rows.all())


@pytest_asyncio.fixture
async def source(db: AsyncSession) -> Source:
    src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLledger"})
    db.add(src)
    await db.flush()
    return src


@pytest.mark.asyncio
async def test_a_full_sync_records_each_chapter_and_completes_the_video(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    video_id = _video_id()
    with _mocked_sync(_video(video_id), tmp_path, extract=_frames):
        await ingestion_orchestrator.sync_source(source.id, db)
    with _mocked_sync(_video(video_id), tmp_path, extract=_frames) as download:
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    assert await _lineup_starts(db, video_id) == [0, 90]
    assert await _ledger(db, video_id) == (True, {0: OUTCOME_LINEUP, 90: OUTCOME_LINEUP})
    # A complete video is not fetched or downloaded again.
    download.assert_not_called()
    assert (stats.video_count, stats.chapter_count, stats.failure_code) == (0, 0, None)


@pytest.mark.asyncio
async def test_a_sync_stopped_mid_video_resumes_the_remaining_chapters(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """The job is fenced (superseded) after the first chapter: the next sync does only the second."""
    video_id = _video_id()
    calls = 0

    async def _stop_after_first_chapter(stats) -> None:
        if stats.chapter_count == 1:
            raise SyncJobSuperseded("replaced")

    with _mocked_sync(_video(video_id), tmp_path, extract=_frames):
        with pytest.raises(SyncJobSuperseded):
            await ingestion_orchestrator.sync_source(source.id, db, on_progress=_stop_after_first_chapter)
    assert await _ledger(db, video_id) == (False, {0: OUTCOME_LINEUP})

    async def _count_frames(video_path: Path, timestamps: list[float]) -> list[bytes]:
        nonlocal calls
        calls += 1
        assert all(90 < t < 200 for t in timestamps), "only the second chapter is left"
        return list(_FRAMES)

    with _mocked_sync(_video(video_id), tmp_path, extract=_count_frames):
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    assert calls == 1
    assert (stats.video_count, stats.chapter_count) == (1, 1)
    assert await _lineup_starts(db, video_id) == [0, 90]
    assert await _ledger(db, video_id) == (True, {0: OUTCOME_LINEUP, 90: OUTCOME_LINEUP})


@pytest.mark.asyncio
async def test_a_failed_chapter_is_retried_but_a_rejected_or_skipped_one_is_not(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """Chapter 0 becomes a lineup the operator rejects (hides); chapter 90's ffmpeg fails.

    The next sync retries only chapter 90, and its "not a lineup" verdict is
    final: a third sync looks at neither chapter again.
    """
    video_id = _video_id()
    extracted: list[float] = []

    async def _second_chapter_fails(video_path: Path, timestamps: list[float]) -> list[bytes]:
        if timestamps[0] > 90:
            raise FrameExtractionError("ffmpeg failed", timestamp=timestamps[0], returncode=1, stderr="")
        return list(_FRAMES)

    with _mocked_sync(_video(video_id), tmp_path, extract=_second_chapter_fails):
        first = await ingestion_orchestrator.sync_source(source.id, db)
    assert (first.chapter_count, first.error_count) == (1, 1)
    assert await _ledger(db, video_id) == (False, {0: OUTCOME_LINEUP, 90: OUTCOME_FAILED})

    rejected = (await db.execute(select(Lineup).where(Lineup.youtube_video_id == video_id))).scalar_one()
    rejected.status = "hidden"
    await db.flush()

    async def _record(video_path: Path, timestamps: list[float]) -> list[bytes]:
        extracted.append(timestamps[0])
        return list(_FRAMES)

    not_a_lineup = ClassificationResult(success=True, is_lineup=False, confidence=0.9)
    with (
        _mocked_sync(_video(video_id), tmp_path, extract=_record),
        patch(f"{_ORCH}._classify_chapter", new_callable=AsyncMock, return_value=not_a_lineup),
    ):
        await ingestion_orchestrator.sync_source(source.id, db)
    assert len(extracted) == 1 and extracted[0] > 90
    assert await _ledger(db, video_id) == (True, {0: OUTCOME_LINEUP, 90: OUTCOME_SKIPPED})
    # The rejected lineup was not re-ingested and the skipped chapter made no row.
    assert await _lineup_starts(db, video_id) == [0]

    with _mocked_sync(_video(video_id), tmp_path, extract=_record) as download:
        await ingestion_orchestrator.sync_source(source.id, db)
    download.assert_not_called()


@pytest.mark.asyncio
async def test_a_dead_syncs_claim_is_taken_over_and_a_live_one_is_left(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    video_id = _video_id()
    now = datetime.now(timezone.utc)
    await ingestion_ledger_repo.start_video(db, video_id)
    # Chapter 0: claimed by a sync that died long ago. Chapter 90: claimed just now by a live sync.
    db.add_all([
        IngestionChapter(
            youtube_video_id=video_id, chapter_start_seconds=0, outcome=OUTCOME_CLAIMED,
            claimed_at=now - CLAIM_LEASE - timedelta(minutes=1),
        ),
        IngestionChapter(
            youtube_video_id=video_id, chapter_start_seconds=90, outcome=OUTCOME_CLAIMED, claimed_at=now,
        ),
    ])
    await db.flush()

    with _mocked_sync(_video(video_id), tmp_path, extract=_frames):
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    assert (stats.chapter_count, stats.error_count, stats.failure_code) == (1, 0, None)
    assert await _lineup_starts(db, video_id) == [0]
    assert await _ledger(db, video_id) == (False, {0: OUTCOME_LINEUP, 90: OUTCOME_CLAIMED})


@pytest.mark.asyncio
async def test_a_lost_claim_writes_no_lineup(db_engine) -> None:
    """A sync that outlived its lease finds its claim taken over: its insert is rolled back (real connections)."""
    sessions = async_sessionmaker(db_engine, expire_on_commit=False)
    video_id = _video_id()
    fields = {"title": "x", "youtube_video_id": video_id, "chapter_start_seconds": 0, "status": "pending_review"}
    try:
        async with sessions() as slow, sessions() as fresh:
            await ingestion_ledger_repo.start_video(slow, video_id)
            stale = await ingestion_ledger_repo.claim_chapter(slow, video_id, 0)
            assert stale is not None
            # The lease runs out while the slow sync is alive: its token ages with the row.
            stale.claimed_at = (
                await slow.execute(
                    update(IngestionChapter)
                    .where(IngestionChapter.id == stale.chapter_id)
                    .values(claimed_at=IngestionChapter.claimed_at - CLAIM_LEASE - timedelta(seconds=1))
                    .returning(IngestionChapter.claimed_at)
                )
            ).scalar_one()
            await slow.commit()
            taken_over = await ingestion_ledger_repo.claim_chapter(fresh, video_id, 0)
            assert taken_over is not None

            with pytest.raises(ChapterClaimLostError):
                await ingestion_ledger_repo.record_lineup(slow, stale, fields)
            assert await ingestion_ledger_repo.fail_chapter(slow, stale) is None  # not its claim any more
            assert await _lineup_starts(slow, video_id) == []
            assert await _ledger(slow, video_id) == (False, {0: OUTCOME_CLAIMED})

            await ingestion_ledger_repo.record_lineup(fresh, taken_over, fields)
            assert await _lineup_starts(fresh, video_id) == [0]
    finally:
        async with sessions.begin() as cleanup:
            await cleanup.execute(delete(IngestionVideo).where(IngestionVideo.youtube_video_id == video_id))
            await cleanup.execute(delete(Lineup).where(Lineup.youtube_video_id == video_id))


@pytest.mark.asyncio
async def test_claims_and_lease_checks_use_the_database_clock(db: AsyncSession) -> None:
    """No worker time reaches a claim, a renewal or a lease check: a worker with a skewed clock can't
    steal a live claim or hold a dead one forever. Each statement reads ``clock_timestamp()``."""
    video_id = _video_id()
    statements: list[tuple[str, object]] = []

    def _capture(conn, cursor, statement, parameters, context, executemany) -> None:
        statements.append((statement, parameters))

    engine = db.get_bind()
    event.listen(engine, "before_cursor_execute", _capture)
    try:
        await ingestion_ledger_repo.start_video(db, video_id)
        claim = await ingestion_ledger_repo.claim_chapter(db, video_id, 0)
        assert claim is not None
        token = claim.claimed_at
        await ingestion_ledger_repo.renew_claim(db, claim)
        await ingestion_ledger_repo.unavailable_chapter_starts(db, video_id)
    finally:
        event.remove(engine, "before_cursor_execute", _capture)

    lease_statements = [
        (sql, params) for sql, params in statements if "ingestion_chapter" in sql and "ingestion_video" not in sql
    ]
    assert len(lease_statements) == 3
    for sql, _ in lease_statements:
        assert "clock_timestamp()" in sql
        assert not re.search(r"\bnow\(\)|statement_timestamp|transaction_timestamp|current_timestamp", sql, re.I), sql
    # No time reaches a statement but the fencing token the renewal holds (its WHERE).
    times = [[v for v in _flatten(params) if isinstance(v, datetime)] for _, params in lease_statements]
    assert times == [[], [token], []], times


def _flatten(params: object) -> Iterator[object]:
    if isinstance(params, dict):
        params = list(params.values())
    for value in params if isinstance(params, (list, tuple)) else [params]:
        if isinstance(value, (list, tuple, dict)):
            yield from _flatten(value)
        else:
            yield value


@pytest.mark.asyncio
async def test_a_video_whose_lineups_came_from_the_pack_is_not_ingested(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """Pack (and hand-made) lineups key frame-study spans, not YouTube chapters: the sync leaves them alone."""
    video_id = _video_id()
    suffix = uuid.uuid4().hex[:8]
    game = Game(slug=f"led-game-{suffix}", name="g", side_a_label="T", side_b_label="CT")
    db.add(game)
    await db.flush()
    map_obj = Map(game_id=game.id, slug=f"led-map-{suffix}", name="m")
    db.add(map_obj)
    await db.flush()
    zone = MapZone(map_id=map_obj.id, slug=f"led-zone-{suffix}", name="z", polygon_points=[])
    util = UtilityType(game_id=game.id, slug=f"led-util-{suffix}", name="u")
    db.add_all([zone, util])
    await db.flush()
    await upsert_imported_lineup(
        db,
        lineup_id=uuid.uuid4(),
        fields={
            "title": "From the pack", "youtube_video_id": video_id, "chapter_start_seconds": 37,
            "game_id": game.id, "map_id": map_obj.id, "target_zone_id": zone.id, "stand_zone_id": zone.id,
            "utility_type_id": util.id, "side": "side_a", "source_id": source.id,
        },
    )
    with _mocked_sync(_video(video_id), tmp_path, extract=_frames) as download:
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    download.assert_not_called()
    assert stats.failure_code is None
    assert await _lineup_starts(db, video_id) == [37]
    assert await _ledger(db, video_id) == (False, {})


@pytest.mark.asyncio
async def test_the_database_allows_one_row_per_video_chapter(db: AsyncSession) -> None:
    video_id = _video_id()
    await ingestion_ledger_repo.start_video(db, video_id)
    await ingestion_ledger_repo.start_video(db, video_id)  # a second source starting it: no error
    now = datetime.now(timezone.utc)
    nested = await db.begin_nested()
    db.add_all([
        IngestionChapter(youtube_video_id=video_id, chapter_start_seconds=5, outcome=OUTCOME_SKIPPED, claimed_at=now),
        IngestionChapter(youtube_video_id=video_id, chapter_start_seconds=5, outcome=OUTCOME_SKIPPED, claimed_at=now),
    ])
    with pytest.raises(IntegrityError, match="uq_ingestionchapter_video_start"):
        await db.flush()
    await nested.rollback()
    count = await db.scalar(select(func.count()).select_from(IngestionVideo).where(IngestionVideo.youtube_video_id == video_id))
    assert count == 1


@pytest.mark.asyncio
async def test_two_sources_syncing_one_video_at_once_ingest_each_chapter_once(db_engine, tmp_path: Path) -> None:
    """Source A is inside chapter 0 when source B syncs the same video (real connections).

    B leaves chapter 0 to A and does chapter 90; A then finds chapter 90 done.
    One lineup per chapter, and the video complete. Cleans up what it commits.
    """
    sessions = async_sessionmaker(db_engine, expire_on_commit=False)
    video_id = _video_id()
    async with sessions.begin() as setup:
        source_a = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLa"})
        source_b = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLb"})
        setup.add_all([source_a, source_b])

    a_inside = asyncio.Event()
    a_may_go_on = asyncio.Event()
    calls = 0

    async def _first_call_waits(video_path: Path, timestamps: list[float]) -> list[bytes]:
        nonlocal calls
        calls += 1
        if calls == 1:
            a_inside.set()
            await a_may_go_on.wait()
        return list(_FRAMES)

    try:
        with _mocked_sync(_video(video_id), tmp_path, extract=_first_call_waits):
            async with sessions() as db_a, sessions() as db_b:
                sync_a = asyncio.create_task(ingestion_orchestrator.sync_source(source_a.id, db_a))
                await asyncio.wait_for(a_inside.wait(), 5)
                stats_b = await ingestion_orchestrator.sync_source(source_b.id, db_b)
                a_may_go_on.set()
                stats_a = await sync_a

        assert (stats_a.chapter_count, stats_b.chapter_count) == (1, 1)
        assert stats_a.failure_code is None and stats_b.failure_code is None
        async with sessions() as check:
            assert await _lineup_starts(check, video_id) == [0, 90]
            owners = dict(
                (await check.execute(
                    select(Lineup.chapter_start_seconds, Lineup.source_id).where(Lineup.youtube_video_id == video_id)
                )).all()
            )
            assert owners == {0: source_a.id, 90: source_b.id}
            assert await _ledger(check, video_id) == (True, {0: OUTCOME_LINEUP, 90: OUTCOME_LINEUP})
    finally:
        async with sessions.begin() as cleanup:
            await cleanup.execute(delete(IngestionVideo).where(IngestionVideo.youtube_video_id == video_id))
            await cleanup.execute(delete(Lineup).where(Lineup.youtube_video_id == video_id))
            await cleanup.execute(delete(Source).where(Source.id.in_([source_a.id, source_b.id])))


@pytest.mark.asyncio
async def test_two_concurrent_claims_of_one_chapter_have_one_winner(db_engine) -> None:
    """The second claim waits on the first's uncommitted row, then gets nothing."""
    sessions = async_sessionmaker(db_engine, expire_on_commit=False)
    video_id = _video_id()
    async with sessions() as setup:
        await ingestion_ledger_repo.start_video(setup, video_id)
    now = datetime.now(timezone.utc)
    try:
        async with sessions() as first, sessions() as second:
            # The first claim's row, not yet committed.
            await first.begin()
            await first.execute(
                insert(IngestionChapter).values(
                    youtube_video_id=video_id, chapter_start_seconds=0, outcome=OUTCOME_CLAIMED, claimed_at=now
                )
            )
            waiting = asyncio.create_task(ingestion_ledger_repo.claim_chapter(second, video_id, 0))
            with pytest.raises(TimeoutError):
                await asyncio.wait_for(asyncio.shield(waiting), 0.3)
            await first.commit()
            assert await waiting is None
    finally:
        async with sessions.begin() as cleanup:
            await cleanup.execute(delete(IngestionVideo).where(IngestionVideo.youtube_video_id == video_id))


@pytest.mark.asyncio
async def test_a_chapter_that_always_fails_is_abandoned_and_stops_failing_the_sync(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """The source's only video has one chapter ffmpeg can never cut: three tries, then the video is complete."""
    video_id = _video_id()

    async def _second_chapter_always_fails(video_path: Path, timestamps: list[float]) -> list[bytes]:
        if timestamps[0] > 90:
            raise FrameExtractionError("ffmpeg failed", timestamp=timestamps[0], returncode=1, stderr="")
        return list(_FRAMES)

    failures = []
    for _ in range(MAX_CHAPTER_ATTEMPTS + 1):
        with _mocked_sync(_video(video_id), tmp_path, extract=_second_chapter_always_fails) as download:
            stats = await ingestion_orchestrator.sync_source(source.id, db)
        failures.append((download.call_count, stats.error_count, stats.failure_code, stats.abandoned_count))

    # Sync 1 makes chapter 0's lineup; syncs 2-3 retry chapter 90 alone (so the
    # sync fails: its only video failed); then it is abandoned and nothing runs.
    assert failures == [
        (1, 1, None, 0),
        (1, 1, "all_videos_failed", 0),
        (1, 1, "all_videos_failed", 1),  # the third attempt is chapter 90's last: this sync abandons it
        (0, 0, None, 0),
    ]
    assert await _ledger(db, video_id) == (True, {0: OUTCOME_LINEUP, 90: OUTCOME_ABANDONED})


@pytest.mark.asyncio
async def test_a_failed_classifier_call_leaves_the_chapter_for_the_next_sync(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """An outage is not a verdict: counted as handled (no error), but the chapter is retried."""
    video_id = _video_id()
    outage = ClassificationResult(
        success=False, error_codes=["overloaded_error"], failure_kind=ClassifierFailureKind.TRANSIENT
    )
    with (
        _mocked_sync(_video(video_id), tmp_path, extract=_frames),
        patch(f"{_ORCH}._classify_chapter", new_callable=AsyncMock, return_value=outage),
    ):
        first = await ingestion_orchestrator.sync_source(source.id, db)
    assert (first.chapter_count, first.error_count, first.failure_code) == (2, 0, None)
    assert await _ledger(db, video_id) == (False, {0: OUTCOME_FAILED, 90: OUTCOME_FAILED})

    # An outage longer than the attempt budget still loses nothing.
    for _ in range(MAX_CHAPTER_ATTEMPTS + 1):
        with (
            _mocked_sync(_video(video_id), tmp_path, extract=_frames),
            patch(f"{_ORCH}._classify_chapter", new_callable=AsyncMock, return_value=outage),
        ):
            await ingestion_orchestrator.sync_source(source.id, db)
    assert await _ledger(db, video_id) == (False, {0: OUTCOME_FAILED, 90: OUTCOME_FAILED})

    with _mocked_sync(_video(video_id), tmp_path, extract=_frames):
        await ingestion_orchestrator.sync_source(source.id, db)
    assert await _lineup_starts(db, video_id) == [0, 90]
    assert await _ledger(db, video_id) == (True, {0: OUTCOME_LINEUP, 90: OUTCOME_LINEUP})


@pytest.mark.asyncio
async def test_a_claim_taken_over_mid_chapter_ends_as_taken_and_the_sync_goes_on(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """Another sync takes chapter 0 over while this one classifies it: this one writes nothing
    for it, raises nothing, and still ingests chapter 90 (the source object stays usable)."""
    video_id = _video_id()
    real_classify = ingestion_orchestrator._classify_chapter

    async def _taken_over_during_chapter_0(db_, frames, video_meta, chapter, source_):
        if chapter.start_seconds == 0:
            await db_.execute(
                IngestionChapter.__table__.update()
                .where(IngestionChapter.youtube_video_id == video_id, IngestionChapter.chapter_start_seconds == 0)
                .values(claimed_at=datetime.now(timezone.utc) + timedelta(seconds=1))
            )
            await db_.commit()
        return await real_classify(db_, frames, video_meta, chapter, source_)

    with (
        _mocked_sync(_video(video_id), tmp_path, extract=_frames),
        patch(f"{_ORCH}._classify_chapter", side_effect=_taken_over_during_chapter_0),
    ):
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    assert (stats.chapter_count, stats.error_count, stats.failure_code) == (1, 0, None)
    assert await _lineup_starts(db, video_id) == [90]
    assert await _ledger(db, video_id) == (False, {0: OUTCOME_CLAIMED, 90: OUTCOME_LINEUP})


@pytest.mark.asyncio
async def test_a_failed_insert_leaves_the_sync_able_to_go_on(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """The insert of chapter 0's lineup fails in the database: chapter 90 is still ingested."""
    video_id = _video_id()
    def _bad_first(payload, suggestions):
        fields = ingestion_lineup_fields(payload, suggestions)
        if payload.chapter_start_seconds == 0:
            fields["side"] = "not-a-side"  # violates ck_lineup_side
        return fields

    with (
        _mocked_sync(_video(video_id), tmp_path, extract=_frames),
        patch("app.services.ingestion.chapter_lineup_steps.ingestion_lineup_fields", side_effect=_bad_first),
    ):
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    assert (stats.chapter_count, stats.error_count, stats.failure_code) == (1, 1, None)
    assert await _lineup_starts(db, video_id) == [90]
    assert await _ledger(db, video_id) == (False, {0: OUTCOME_FAILED, 90: OUTCOME_LINEUP})


@pytest.mark.asyncio
async def test_a_video_with_no_chapters_is_not_tracked(db: AsyncSession, source: Source, tmp_path: Path) -> None:
    """Nothing to ingest: no ledger row, so lineups made for it later some other way still keep the sync away."""
    video_id = _video_id()
    chapterless = VideoMeta(**{**_video(video_id).__dict__, "chapters": []})
    with _mocked_sync(chapterless, tmp_path, extract=_frames) as download:
        stats = await ingestion_orchestrator.sync_source(source.id, db)
    download.assert_not_called()
    assert stats.failure_code is None
    assert await ingestion_ledger_repo.video_completion(db, [video_id]) == {}


@pytest.mark.asyncio
async def test_a_chapter_that_kills_its_sync_every_time_is_abandoned(
    db: AsyncSession, source: Source, tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    """Chapter 90's last attempt died holding its claim: taking it over abandons it instead of trying again."""
    video_id = _video_id()
    await ingestion_ledger_repo.start_video(db, video_id)
    db.add(IngestionChapter(
        youtube_video_id=video_id, chapter_start_seconds=90, outcome=OUTCOME_CLAIMED,
        attempt_count=MAX_CHAPTER_ATTEMPTS, claimed_at=datetime.now(timezone.utc) - CLAIM_LEASE - timedelta(minutes=1),
    ))
    await db.flush()

    extracted: list[float] = []

    async def _record(video_path: Path, timestamps: list[float]) -> list[bytes]:
        extracted.append(timestamps[0])
        return list(_FRAMES)

    with caplog.at_level(logging.WARNING), _mocked_sync(_video(video_id), tmp_path, extract=_record):
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    assert (stats.chapter_count, stats.error_count, stats.failure_code, stats.abandoned_count) == (1, 0, None, 1)
    assert all(t < 90 for t in extracted)  # chapter 90 is never framed or classified
    assert any(
        "Chapter abandoned: its last" in r.getMessage() and "chapter_start=90" in r.getMessage()
        for r in caplog.records if r.levelno == logging.WARNING
    )
    assert await _lineup_starts(db, video_id) == [0]
    assert await _ledger(db, video_id) == (True, {0: OUTCOME_LINEUP, 90: OUTCOME_ABANDONED})


@pytest.mark.asyncio
@pytest.mark.parametrize("answer", ["not json", "[1, 2]", "null", "3"])
async def test_a_chapter_the_classifier_cannot_answer_is_abandoned(
    db: AsyncSession, source: Source, tmp_path: Path, answer: str
) -> None:
    """An answer that isn't a JSON object is the chapter's fault (through the real grid
    classifier): it uses an attempt each time, so it can't cost forever."""
    video_id = _video_id()
    counted: list[int] = []
    for _ in range(MAX_CHAPTER_ATTEMPTS):
        with (
            _mocked_sync(_video(video_id), tmp_path, extract=_frames),
            patch("app.services.classification.grid_classifier.settings") as grid_settings,
            patch(CLASSIFIER_CALL_PATCH) as client_cls,
        ):
            ingestion_orchestrator.settings.enable_classifier = True
            ingestion_orchestrator.settings.anthropic_api_key = "sk-test"
            grid_settings.anthropic_api_key = "sk-test"
            grid_settings.claude_classifier_model = "claude-haiku-4-5-20251001"
            client_cls.return_value = async_anthropic_client()
            client_cls.return_value.messages.create.return_value = MagicMock(content=[MagicMock(text=answer)])
            stats = await ingestion_orchestrator.sync_source(source.id, db)
        assert (stats.error_count, stats.failure_code) == (0, None)
        counted.append(stats.abandoned_count)

    assert counted == [0, 0, 2]  # both chapters are on their last attempt in the third sync
    assert await _ledger(db, video_id) == (True, {0: OUTCOME_ABANDONED, 90: OUTCOME_ABANDONED})
    assert await _lineup_starts(db, video_id) == []


@pytest.mark.asyncio
async def test_no_api_key_fails_the_sync_before_any_download(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    video_id = _video_id()
    with _mocked_sync(_video(video_id), tmp_path, extract=_frames) as download:
        ingestion_orchestrator.settings.enable_classifier = True
        ingestion_orchestrator.settings.anthropic_api_key = ""
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    download.assert_not_called()
    assert stats.failure_code == "classifier_unavailable"
    assert "missing_api_key" in stats.failure_reason
    assert await _ledger(db, video_id) == (False, {})


def _api_error(cls: type[anthropic.APIStatusError], status: int, error_type: str) -> anthropic.APIStatusError:
    request = httpx.Request("GET", "https://api.anthropic.com/v1/models/m")
    body = {"type": "error", "error": {"type": error_type, "message": "no"}}
    return cls("no", response=httpx.Response(status, request=request, json=body), body=body)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("exc", "code"),
    [
        (_api_error(anthropic.AuthenticationError, 401, "authentication_error"), "authentication_error"),
        (_api_error(anthropic.PermissionDeniedError, 403, "permission_error"), "permission_error"),
        (_api_error(anthropic.NotFoundError, 404, "not_found_error"), "not_found_error"),
    ],
)
async def test_a_key_or_model_anthropic_refuses_fails_the_sync_before_any_download(
    db: AsyncSession, source: Source, tmp_path: Path, exc: anthropic.APIStatusError, code: str
) -> None:
    video_id = _video_id()
    with (
        _mocked_sync(_video(video_id), tmp_path, extract=_frames) as download,
        patch.object(classifier_access, "retrieve_model", AsyncMock(side_effect=exc)) as retrieve,
    ):
        ingestion_orchestrator.settings.enable_classifier = True
        ingestion_orchestrator.settings.anthropic_api_key = "sk-test"
        ingestion_orchestrator.settings.claude_classifier_model = "claude-x"
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    retrieve.assert_awaited_once_with("sk-test", "claude-x")
    download.assert_not_called()
    assert stats.failure_code == "classifier_unavailable"
    assert code in stats.failure_reason
    assert await _ledger(db, video_id) == (False, {})


@pytest.mark.asyncio
async def test_a_model_check_outage_lets_the_sync_go_on(db: AsyncSession, source: Source, tmp_path: Path) -> None:
    video_id = _video_id()
    outage = _api_error(anthropic.OverloadedError, 529, "overloaded_error")
    not_a_lineup = ClassificationResult(success=True, is_lineup=False, confidence=0.9)
    with (
        _mocked_sync(_video(video_id), tmp_path, extract=_frames) as download,
        patch.object(classifier_access, "retrieve_model", AsyncMock(side_effect=outage)),
        patch(f"{_ORCH}._classify_chapter", new_callable=AsyncMock, return_value=not_a_lineup),
    ):
        ingestion_orchestrator.settings.enable_classifier = True
        ingestion_orchestrator.settings.anthropic_api_key = "sk-test"
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    download.assert_called_once()
    assert stats.failure_code is None
    assert await _ledger(db, video_id) == (True, {0: OUTCOME_SKIPPED, 90: OUTCOME_SKIPPED})


@pytest.mark.asyncio
async def test_a_refused_api_key_stops_the_sync_and_uses_no_attempt(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    video_id = _video_id()
    refused = ClassificationResult(
        success=False, error_codes=["authentication_error"], failure_kind=ClassifierFailureKind.CONFIG
    )
    classify = AsyncMock(return_value=refused)
    with (
        _mocked_sync(_video(video_id), tmp_path, extract=_frames),
        patch(f"{_ORCH}._classify_chapter", classify),
    ):
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    assert classify.await_count == 1  # chapter 90 isn't tried
    assert stats.failure_code == "classifier_unavailable"
    assert "authentication_error" in stats.failure_reason
    assert await _ledger(db, video_id) == (False, {0: OUTCOME_FAILED})
    attempts = await db.scalar(select(IngestionChapter.attempt_count).where(IngestionChapter.youtube_video_id == video_id))
    assert attempts == 0


@pytest.mark.asyncio
async def test_a_classifier_that_raises_leaves_the_chapter_unjudged(db: AsyncSession, source: Source) -> None:
    """Not the classifier-disabled path: no lineup without a verdict."""
    chapter = ingestion_orchestrator.Chapter(title="A", start_seconds=0, end_seconds=90)
    with (
        patch.object(ingestion_orchestrator, "settings") as settings,
        patch(f"{_ORCH}.classify_frames_for_lineup_decision", side_effect=RuntimeError("boom")),
    ):
        settings.enable_classifier = True
        result = await ingestion_orchestrator._classify_chapter(db, _FRAMES, _video(_video_id()), chapter, source)
    assert result is not None
    assert (result.success, result.failure_kind) == (False, ClassifierFailureKind.TRANSIENT)


@pytest.mark.asyncio
async def test_a_chapter_skipped_after_its_claim_was_lost_is_not_counted_as_done(db: AsyncSession) -> None:
    video_id = _video_id()
    await ingestion_ledger_repo.start_video(db, video_id)
    chapter = ingestion_orchestrator.Chapter(title="A", start_seconds=0, end_seconds=90)

    async def _lose_claim_then_skip(claim) -> ChapterOutcome:
        await db.execute(
            update(IngestionChapter)
            .where(IngestionChapter.id == claim.chapter_id)
            .values(claimed_at=claim.claimed_at + timedelta(seconds=1))
        )
        return ChapterOutcome.SKIPPED

    assert await ingestion_ledger.run_claimed(db, video_id, chapter, _lose_claim_then_skip) == ChapterRun(ChapterOutcome.TAKEN)
    assert await _ledger(db, video_id) == (False, {0: OUTCOME_CLAIMED})


@pytest.mark.asyncio
async def test_only_a_lineup_chapter_points_at_a_lineup(db: AsyncSession, source: Source) -> None:
    video_id = _video_id()
    await ingestion_ledger_repo.start_video(db, video_id)
    lineup = Lineup(title="x", youtube_video_id=video_id, chapter_start_seconds=0, status="pending_review")
    db.add(lineup)
    await db.flush()
    nested = await db.begin_nested()
    db.add(IngestionChapter(
        youtube_video_id=video_id, chapter_start_seconds=0, outcome=OUTCOME_SKIPPED,
        lineup_id=lineup.id, claimed_at=datetime.now(timezone.utc),
    ))
    with pytest.raises(IntegrityError, match="ck_ingestionchapter_lineup_id"):
        await db.flush()
    await nested.rollback()


@pytest.mark.asyncio
async def test_a_database_error_from_the_classifier_stops_the_sync_instead_of_becoming_a_failed_call(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """A SQLAlchemyError has aborted the transaction, so no outcome can be recorded for the chapter:
    it propagates out of ``sync_source`` (and is not turned into a TRANSIENT result the way any
    other unexpected error is)."""
    broken = OperationalError("SELECT 1", {}, Exception("connection lost"))
    with (
        _mocked_sync(_video(_video_id()), tmp_path, extract=_frames),
        patch(f"{_ORCH}.classify_frames_for_lineup_decision", new_callable=AsyncMock, side_effect=broken),
        pytest.raises(OperationalError),
    ):
        ingestion_orchestrator.settings.enable_classifier = True
        ingestion_orchestrator.settings.anthropic_api_key = "sk-test"
        await ingestion_orchestrator.sync_source(source.id, db)


@pytest.mark.asyncio
async def test_any_other_unexpected_classifier_error_is_a_passing_failure(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """The counterpart: a non-database error leaves the chapters to be retried without using an attempt."""
    video_id = _video_id()
    with (
        _mocked_sync(_video(video_id), tmp_path, extract=_frames),
        patch(f"{_ORCH}.classify_frames_for_lineup_decision", new_callable=AsyncMock, side_effect=RuntimeError("boom")),
    ):
        ingestion_orchestrator.settings.enable_classifier = True
        ingestion_orchestrator.settings.anthropic_api_key = "sk-test"
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    assert (stats.error_count, stats.failure_code) == (0, None)
    assert OUTCOME_ABANDONED not in (await _ledger(db, video_id))[1].values()
