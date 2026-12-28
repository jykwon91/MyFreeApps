"""A sync stops when the same 4xx keeps rejecting different chapters, instead of abandoning them all."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import AsyncMock, patch

import anthropic
import httpx
import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ingestion_ledger_constants import (
    MAX_CHAPTER_ATTEMPTS,
    OUTCOME_ABANDONED,
    OUTCOME_CLAIMED,
    OUTCOME_FAILED,
    OUTCOME_LINEUP,
    REPEATED_REJECTION_LIMIT,
)
from app.models.game.ingestion_chapter import IngestionChapter
from app.models.game.ingestion_video import IngestionVideo
from app.models.game.source import Source
from app.repositories.game import ingestion_ledger_repo
from app.repositories.game.chapter_claim import ChapterClaim
from app.services.classification.classification_result import ClassificationResult
from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.classification.grid_classifier import classify_frames_for_lineup_decision
from app.services.ingestion import ingestion_orchestrator
from app.services.ingestion.classifier_rejection_streak import ClassifierRejectionStreak
from app.services.ingestion.classifier_unavailable_error import ClassifierUnavailableError
from app.services.ingestion.youtube_fetcher import VideoMeta

from async_anthropic_mock import CLASSIFIER_CALL_PATCH, async_anthropic_client
from test_ingestion_ledger import _frames, _ledger, _mocked_sync, _video_id

_CHAPTER_COUNT = 6
_ORCH = "app.services.ingestion.ingestion_orchestrator"


def _rejected(error_type: str = "invalid_request_error", status: int = 400) -> ClassificationResult:
    return ClassificationResult(
        success=False, error_codes=[error_type], failure_kind=ClassifierFailureKind.CHAPTER, api_status=status
    )


def _judged() -> ClassificationResult:
    return ClassificationResult(success=True, is_lineup=False, confidence=0.9)


def _unparseable() -> ClassificationResult:
    return ClassificationResult(
        success=False, error_codes=["response_processing_error"], failure_kind=ClassifierFailureKind.CHAPTER
    )


def _outage() -> ClassificationResult:
    return ClassificationResult(
        success=False, error_codes=["rate_limit_error"], failure_kind=ClassifierFailureKind.TRANSIENT, api_status=429
    )


def _claim(attempt: int = 1) -> ChapterClaim:
    return ChapterClaim(chapter_id=uuid.uuid4(), claimed_at=datetime.now(timezone.utc), attempt=attempt)


def _observe_all(results: list[ClassificationResult]) -> None:
    streak = ClassifierRejectionStreak()
    for result in results:
        streak.observe(result, _claim())


def test_the_limit_is_three_distinct_chapters() -> None:
    assert REPEATED_REJECTION_LIMIT == 3


def test_the_nth_distinct_chapter_with_the_same_rejection_stops_the_sync() -> None:
    with pytest.raises(ClassifierUnavailableError) as stopped:
        _observe_all([_rejected()] * REPEATED_REJECTION_LIMIT)
    assert stopped.value.error_codes == ["invalid_request_error"]


def test_one_chapter_seen_again_is_not_distinct() -> None:
    streak = ClassifierRejectionStreak()
    claim = _claim()
    for _ in range(REPEATED_REJECTION_LIMIT * 2):
        streak.observe(_rejected(), claim)


def test_a_stop_charges_the_chapter_that_tripped_it_and_names_the_others_for_a_refund() -> None:
    streak = ClassifierRejectionStreak()
    earlier = [_claim(), _claim(2)]
    for claim in earlier:
        streak.observe(_rejected(), claim)
    with pytest.raises(ClassifierUnavailableError) as stopped:
        streak.observe(_rejected(), _claim())
    assert stopped.value.rejected_claims == tuple(earlier)
    assert stopped.value.charges_chapter is True


@pytest.mark.parametrize("breaker", [_judged, _unparseable, _outage, lambda: _rejected("request_too_large", 413)])
def test_anything_else_in_between_breaks_the_streak(breaker) -> None:
    _observe_all([_rejected()] * (REPEATED_REJECTION_LIMIT - 1) + [breaker()] + [_rejected()] * (REPEATED_REJECTION_LIMIT - 1))


@pytest.mark.parametrize(
    "result",
    [
        ClassificationResult(
            success=False, error_codes=["overloaded_error"], failure_kind=ClassifierFailureKind.CHAPTER, api_status=529
        ),
        ClassificationResult(
            success=False, error_codes=["authentication_error"], failure_kind=ClassifierFailureKind.CONFIG, api_status=401
        ),
    ],
    ids=["5xx", "config"],
)
def test_only_a_4xx_counted_against_the_chapter_builds_a_streak(result: ClassificationResult) -> None:
    _observe_all([result] * (REPEATED_REJECTION_LIMIT * 2))


@pytest.mark.asyncio
async def test_the_grid_classifier_reports_the_status_of_a_rejection(db: AsyncSession) -> None:
    body = {"type": "error", "error": {"type": "invalid_request_error", "message": "credit balance is too low"}}
    request = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
    refused = anthropic.BadRequestError("no", response=httpx.Response(400, request=request, json=body), body=body)
    with (
        patch("app.services.classification.grid_classifier.settings") as settings,
        patch(CLASSIFIER_CALL_PATCH) as client_cls,
    ):
        settings.anthropic_api_key = "sk-test"
        settings.claude_classifier_model = "claude-haiku-4-5-20251001"
        client_cls.return_value = async_anthropic_client()
        client_cls.return_value.messages.create.side_effect = refused
        result = await classify_frames_for_lineup_decision(
            db, frames=[b"\x89PNG"], chapter_title="A", attribution_author="T"
        )

    assert (result.failure_kind, result.api_status, result.error_codes) == (
        ClassifierFailureKind.CHAPTER, 400, ["invalid_request_error"],
    )


@pytest_asyncio.fixture
async def source(db: AsyncSession) -> Source:
    src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLstreak"})
    db.add(src)
    await db.flush()
    return src


def _video(video_id: str, chapter_count: int = _CHAPTER_COUNT) -> VideoMeta:
    return VideoMeta(
        video_id=video_id, title="Lineups", description="", duration=600, published_at="20260101",
        channel_name="TestCreator", url=f"https://www.youtube.com/watch?v={video_id}",
        chapters=[{"start_time": i * 90, "end_time": i * 90 + 80, "title": f"Chapter {i}"} for i in range(chapter_count)],
    )


async def _sync(
    db: AsyncSession, source: Source, tmp_path: Path, video_id: str, answers: list[ClassificationResult]
):
    with (
        _mocked_sync(_video(video_id), tmp_path, extract=_frames),
        patch(f"{_ORCH}.classify_frames_for_lineup_decision", new_callable=AsyncMock, side_effect=answers) as classify,
    ):
        ingestion_orchestrator.settings.enable_classifier = True
        ingestion_orchestrator.settings.anthropic_api_key = "sk-test"
        stats = await ingestion_orchestrator.sync_source(source.id, db)
    return stats, classify


@pytest.mark.asyncio
async def test_a_sync_stops_at_the_limit_and_abandons_no_chapter(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    video_id = _video_id()
    stats, classify = await _sync(db, source, tmp_path, video_id, [_rejected()] * _CHAPTER_COUNT)

    assert (stats.failure_code, classify.await_count) == ("classifier_unavailable", REPEATED_REJECTION_LIMIT)
    assert "invalid_request_error" in stats.failure_reason
    complete, outcomes = await _ledger(db, video_id)
    assert complete is False
    assert OUTCOME_ABANDONED not in outcomes.values()
    assert sorted(outcomes) == [0, 90, 180]  # the chapters never reached have no ledger row


async def _seed_chapters(
    db: AsyncSession, rows: tuple[tuple[int, str, int], ...], *, completed: bool = True
) -> tuple[str, dict[int, ChapterClaim]]:
    now = datetime.now(timezone.utc)
    video_id = _video_id()
    db.add(IngestionVideo(youtube_video_id=video_id, completed_at=now if completed else None))
    await db.flush()
    chapters = [
        IngestionChapter(
            youtube_video_id=video_id, chapter_start_seconds=start, outcome=outcome, attempt_count=attempts, claimed_at=now
        )
        for start, outcome, attempts in rows
    ]
    db.add_all(chapters)
    await db.flush()
    return video_id, {
        row.chapter_start_seconds: ChapterClaim(chapter_id=row.id, claimed_at=now, attempt=row.attempt_count)
        for row in chapters
    }


async def _attempts(db: AsyncSession, video_id: str) -> dict[int, int]:
    return dict(
        (await db.execute(
            select(IngestionChapter.chapter_start_seconds, IngestionChapter.attempt_count).where(
                IngestionChapter.youtube_video_id == video_id
            )
        )).all()
    )


@pytest.mark.asyncio
async def test_a_refund_reopens_the_video_of_a_chapter_the_fault_abandoned(db: AsyncSession) -> None:
    video_id, claims = await _seed_chapters(
        db,
        (
            (0, OUTCOME_ABANDONED, MAX_CHAPTER_ATTEMPTS),
            (90, OUTCOME_CLAIMED, 2),
            (180, OUTCOME_LINEUP, 1),
        ),
    )

    await ingestion_ledger_repo.refund_attempts(db, list(claims.values()), now=datetime.now(timezone.utc))

    complete, outcomes = await _ledger(db, video_id)
    assert (complete, outcomes) == (False, {0: OUTCOME_FAILED, 90: OUTCOME_CLAIMED, 180: OUTCOME_LINEUP})
    assert await _attempts(db, video_id) == {0: MAX_CHAPTER_ATTEMPTS - 1, 90: 2, 180: 1}


@pytest.mark.asyncio
async def test_refunding_a_chapter_at_attempt_zero_does_nothing(db: AsyncSession) -> None:
    video_id, claims = await _seed_chapters(db, ((0, OUTCOME_FAILED, 0),), completed=False)

    await ingestion_ledger_repo.refund_attempts(db, [claims[0]], now=datetime.now(timezone.utc))

    assert await _attempts(db, video_id) == {0: 0}
    assert (await _ledger(db, video_id))[1] == {0: OUTCOME_FAILED}


@pytest.mark.asyncio
async def test_a_chapter_whose_claim_was_lost_is_not_refunded(db: AsyncSession) -> None:
    """Another sync failed the chapter since: the row is at a later attempt than the claim's."""
    video_id, claims = await _seed_chapters(db, ((0, OUTCOME_FAILED, 2),))
    stale = ChapterClaim(chapter_id=claims[0].chapter_id, claimed_at=claims[0].claimed_at, attempt=1)

    await ingestion_ledger_repo.refund_attempts(db, [stale], now=datetime.now(timezone.utc))

    assert await _attempts(db, video_id) == {0: 2}
    assert (await _ledger(db, video_id))[0] is True


@pytest.mark.asyncio
async def test_a_success_in_between_keeps_the_sync_going(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    video_id = _video_id()
    answers = [_rejected(), _rejected(), _judged(), _rejected(), _rejected(), _unparseable()]
    stats, classify = await _sync(db, source, tmp_path, video_id, answers)

    assert (stats.failure_code, classify.await_count) == (None, _CHAPTER_COUNT)


@pytest.mark.asyncio
async def test_different_rejections_in_a_row_keep_the_sync_going(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    video_id = _video_id()
    answers = [_rejected(), _rejected("request_too_large", 413), _rejected(), _rejected("request_too_large", 413)] + [_judged()] * 2
    stats, _ = await _sync(db, source, tmp_path, video_id, answers)

    assert stats.failure_code is None


@pytest.mark.asyncio
async def test_the_streak_spans_the_videos_of_one_sync(
    db: AsyncSession, source: Source, tmp_path: Path
) -> None:
    """Two chapters rejected in the first video and one in the second make three in a row."""
    first, second = _video_id(), _video_id()
    videos = {first: _video(first, chapter_count=2), second: _video(second, chapter_count=2)}

    async def _detail(video_id: str) -> VideoMeta:
        return videos[video_id]

    with (
        _mocked_sync(videos[first], tmp_path, extract=_frames),
        patch(f"{_ORCH}.list_videos", new_callable=AsyncMock, return_value=list(videos.values())),
        patch(f"{_ORCH}.fetch_video_detail", side_effect=_detail),
        patch(
            f"{_ORCH}.classify_frames_for_lineup_decision",
            new_callable=AsyncMock,
            side_effect=[_rejected()] * 4,
        ) as classify,
    ):
        ingestion_orchestrator.settings.enable_classifier = True
        ingestion_orchestrator.settings.anthropic_api_key = "sk-test"
        stats = await ingestion_orchestrator.sync_source(source.id, db)

    assert (stats.failure_code, classify.await_count) == ("classifier_unavailable", REPEATED_REJECTION_LIMIT)
    assert (await _ledger(db, second))[1].keys() == {0}
