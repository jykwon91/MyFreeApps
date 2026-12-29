"""Tests for discovery_score_service.score_user_inbox.

Covers:
- Budget exhausted before any scoring: no score_jd calls made.
- Happy path: budget allows N postings → score_jd called N times.
- Transient per-row failure: loop continues after a single transient error.
- Circuit-breaker: 3 consecutive transient failures abort the loop.
- Permanent error: authentication_error / invalid_request_error re-raised immediately.
- Sentry events: emitted on every failure + on circuit-break.
- Error classification: retryable flag correctly set on JobAnalysisError.

score_jd is mocked with AsyncMock throughout (no real Claude calls).
All tests use the standard conftest DB fixtures.
"""
from __future__ import annotations

import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.models.discovery.discovered_job import DiscoveredJob
from app.services.discovery import discovery_score_service
import anthropic
import httpx2
from platform_shared.extraction import AnthropicFailureKind, extraction_error_from_anthropic

from app.core.ai_failure_messages import AI_BUSY_MESSAGE, AI_UNAVAILABLE_MESSAGE
from app.core.ai_quota_constants import BackgroundAiJob
from app.services.job_analysis.job_analysis_service import JobAnalysisError
from tests.ai_budget_fixtures import allowance_for

_ALLOWANCE = allowance_for(uuid.uuid4(), BackgroundAiJob.DISCOVERY_SCORE)

@pytest.fixture(autouse=True)
def _ai_allowed_for_the_fake_users(monkeypatch: pytest.MonkeyPatch) -> None:
    """These tests score for user ids with no users row; access rules are tested elsewhere."""
    monkeypatch.setattr(
        "app.services.ai_usage.ai_access_service.ai_allowed_for_user_id", AsyncMock(return_value=True),
    )


@pytest.fixture(autouse=True)
def _reservation(monkeypatch: pytest.MonkeyPatch) -> AsyncMock:
    """Each posting's reservation is granted unless a test says otherwise (its own tests use a real database)."""
    reserve = AsyncMock(return_value=_ALLOWANCE)
    monkeypatch.setattr(discovery_score_service.ai_quota_service, "reserve_discovery_posting", reserve)
    return reserve


@pytest.fixture(autouse=True)
def _still_scorable(monkeypatch: pytest.MonkeyPatch) -> AsyncMock:
    """Each candidate is still active when its turn comes, unless a test says otherwise (the check's own tests use a real database)."""
    check = AsyncMock(return_value=True)
    monkeypatch.setattr(discovery_score_service, "_is_still_scorable", check)
    return check


_TRANSIENT_KINDS = [k for k in AnthropicFailureKind if k.is_transient]
_PERMANENT_KINDS = [k for k in AnthropicFailureKind if not k.is_transient]
_ANTHROPIC_REQUEST = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")


def _status_error(
    cls: type[anthropic.APIStatusError], status: int, error_type: str,
) -> anthropic.APIStatusError:
    response = httpx2.Response(status, request=_ANTHROPIC_REQUEST)
    body = {"type": "error", "error": {"type": error_type, "message": "provider detail"}}
    return cls("provider detail", response=response, body=body)


# Bound at import time, before conftest's function-scoped
# ``_disable_discovery_scoring_background`` replaces it with a no-op.
_ORIGINAL_SCORE_USER_INBOX = discovery_score_service.score_user_inbox


@pytest.fixture(autouse=True)
def _restore_real_score_user_inbox(monkeypatch: pytest.MonkeyPatch) -> None:
    """This module tests the real scoring loop, so undo the conftest no-op."""
    monkeypatch.setattr(
        discovery_score_service, "score_user_inbox", _ORIGINAL_SCORE_USER_INBOX,
    )


_SCORE_JD_PATH = "app.services.discovery.discovery_score_service.score_discovered_job"
_SESSION_LOCAL_PATH = "app.services.discovery.discovery_score_service.AsyncSessionLocal"
# PR 4b: the score loop now reads its candidate list from the prefilter
# service rather than from ``discovery_repository.list_unscored_for_user``.
# Tests patch the prefilter to return a fixed candidate set.
_PREFILTER_PATH = (
    "app.services.discovery.discovery_score_service."
    "discovery_prefilter_service.rank_unscored_for_user"
)
_SENTRY_CAPTURE_EXC_PATH = "app.services.discovery.discovery_score_service.sentry_sdk.capture_exception"
_SENTRY_CAPTURE_MSG_PATH = "app.services.discovery.discovery_score_service.sentry_sdk.capture_message"
_SENTRY_NEW_SCOPE_PATH = "app.services.discovery.discovery_score_service.sentry_sdk.new_scope"
_SENTRY_SET_TAG_PATH = "app.services.discovery.discovery_score_service.sentry_sdk.set_tag"


def _make_job(user_id: uuid.UUID) -> DiscoveredJob:
    return DiscoveredJob(
        user_id=user_id,
        source="jsearch",
        source_external_id=str(uuid.uuid4()),
        title="Senior Engineer",
        company_name="Acme",
        remote_type="remote",
    )


def _make_analysis(cost: float = 0.005) -> MagicMock:
    analysis = MagicMock()
    analysis.verdict = "strong_fit"
    analysis.verdict_summary = "Great match."
    analysis.total_cost_usd = cost
    return analysis


def _make_transient_error(
    code: str = "rate_limit_error",
    kind: AnthropicFailureKind = AnthropicFailureKind.RATE_LIMITED,
) -> JobAnalysisError:
    """Create a transient JobAnalysisError (a kind a later pass can fix)."""
    return JobAnalysisError.from_ai_failure(kind, code)


def _make_permanent_error(
    code: str = "authentication_error",
    kind: AnthropicFailureKind = AnthropicFailureKind.MISCONFIGURED,
) -> JobAnalysisError:
    """Create a permanent JobAnalysisError (a kind no retry can fix)."""
    return JobAnalysisError.from_ai_failure(kind, code)


def _prefilter_result(rows: list[DiscoveredJob], *, branch: str = "embedding"):
    """Build a PrefilterResult stand-in matching the service contract.

    The score service reads ``.rows``, ``.branch``, and
    ``.eligible_count`` — we mimic those attributes on a MagicMock so
    tests don't import the real dataclass (keeps the patch surface
    narrow and avoids forcing every test to construct the typed object).
    """
    result = MagicMock()
    result.rows = rows
    result.branch = branch
    result.eligible_count = len(rows)
    return result


def _noop_scope_cm() -> MagicMock:
    """Return a MagicMock context-manager that does nothing — stands in for
    sentry_sdk.new_scope() so we don't need real Sentry in tests."""
    scope = MagicMock()
    cm = MagicMock()
    cm.__enter__ = MagicMock(return_value=scope)
    cm.__exit__ = MagicMock(return_value=False)
    return cm


class TestBudgetExhausted:
    @pytest.mark.asyncio
    async def test_no_scoring_when_the_reservation_is_refused(self, _reservation: AsyncMock) -> None:
        """A spent user budget or global ceiling (or AI switched off) refuses the reservation: no Claude call."""
        user_id = uuid.uuid4()
        _reservation.return_value = None

        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=AsyncMock())
        mock_cm.__aexit__ = AsyncMock(return_value=None)
        jobs = [_make_job(user_id) for _ in range(3)]

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(_SCORE_JD_PATH, new=AsyncMock()) as mock_score,
        ):
            await discovery_score_service.score_user_inbox(user_id)

        mock_score.assert_not_called()
        assert _reservation.await_count == 1

    @pytest.mark.asyncio
    async def test_no_scoring_when_no_candidates(self) -> None:
        """score_user_inbox is a no-op when list_unscored_for_user returns empty."""
        user_id = uuid.uuid4()

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result([]))),
            patch(_SCORE_JD_PATH, new=AsyncMock()) as mock_score,
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id)

        mock_score.assert_not_called()


class TestHappyPath:
    @pytest.mark.asyncio
    async def test_budget_allows_n_postings_scores_all(self) -> None:
        """With budget headroom, every candidate in the batch gets scored."""
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(3)]

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        analysis = _make_analysis(cost=0.005)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(_SCORE_JD_PATH, new=AsyncMock(return_value=analysis)) as mock_score,
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        assert mock_score.call_count == 3
        facts = mock_score.call_args.kwargs["facts"]
        assert (facts.title, facts.company, facts.remote_type) == ("Senior Engineer", "Acme", "remote")

    @pytest.mark.asyncio
    async def test_scores_each_posting_by_id(self) -> None:
        """The loop hands over the posting's id, not the row it read earlier.

        ``score_discovered_job`` re-reads and locks the posting after Claude
        answers, so a row loaded before the call can't be written back stale.
        The loop's own read session is closed before any scoring starts.
        """
        user_id = uuid.uuid4()
        job = _make_job(user_id)

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        analysis = _make_analysis(cost=0.005)

        async def _score(*args: object, **kwargs: object) -> object:
            mock_cm.__aexit__.assert_awaited()
            return analysis

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result([job]))),
            patch(_SCORE_JD_PATH, new=AsyncMock(side_effect=_score)) as mock_score,
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        assert mock_score.call_count == 1
        assert mock_score.call_args.args == (user_id, job.id)
        mock_db.commit.assert_not_called()

    @pytest.mark.asyncio
    async def test_posting_changed_while_scoring_is_skipped_not_failed(self) -> None:
        """A posting removed or scored elsewhere mid-call (None) isn't a failure.

        It must not count toward the circuit breaker, and the loop goes on.
        """
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(4)]

        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=AsyncMock())
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(_SCORE_JD_PATH, new=AsyncMock(return_value=None)) as mock_score,
            patch("app.services.discovery.discovery_score_service.sentry_sdk") as mock_sentry,
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        assert mock_score.call_count == 4
        mock_sentry.capture_message.assert_not_called()
        mock_sentry.capture_exception.assert_not_called()

    @pytest.mark.asyncio
    async def test_budget_stops_loop_mid_batch(self, _reservation: AsyncMock) -> None:
        """The loop halts at the first refused reservation, before that posting is scored."""
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(5)]
        _reservation.side_effect = [_ALLOWANCE, None]

        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=AsyncMock())
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(_SCORE_JD_PATH, new=AsyncMock(return_value=_make_analysis())) as mock_score,
        ):
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        assert mock_score.call_count == 1
        assert _reservation.await_count == 2


class TestPostingExpiredBeforeScoring:
    @pytest.mark.asyncio
    async def test_expired_posting_is_skipped_without_reserving_or_scoring(
        self, _reservation: AsyncMock, _still_scorable: AsyncMock,
    ) -> None:
        """A posting that expired after the prefilter read costs nothing; the rest are still scored."""
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(3)]
        for job in jobs:
            job.id = uuid.uuid4()
        _still_scorable.side_effect = [True, False, True]

        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=AsyncMock())
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(_SCORE_JD_PATH, new=AsyncMock(return_value=_make_analysis())) as mock_score,
        ):
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        assert [c.args for c in _still_scorable.await_args_list] == [(user_id, j.id) for j in jobs]
        assert _reservation.await_count == 2
        assert [c.args[1] for c in mock_score.call_args_list] == [jobs[0].id, jobs[2].id]

    @pytest.mark.asyncio
    async def test_skipped_postings_do_not_trip_the_circuit_breaker(
        self, _reservation: AsyncMock, _still_scorable: AsyncMock,
    ) -> None:
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(5)]
        for job in jobs:
            job.id = uuid.uuid4()
        _still_scorable.side_effect = [False, False, False, False, True]

        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=AsyncMock())
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(_SCORE_JD_PATH, new=AsyncMock(return_value=_make_analysis())) as mock_score,
        ):
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        assert mock_score.call_count == 1
        assert _reservation.await_count == 1


class TestTransientErrorHandling:
    @pytest.mark.asyncio
    async def test_single_transient_error_does_not_abort_loop(self) -> None:
        """A single transient failure logs a warning; the loop continues for other rows."""
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(3)]

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        good_analysis = _make_analysis(cost=0.005)
        # 2nd call raises a transient error; 1st and 3rd succeed.
        mock_score = AsyncMock(
            side_effect=[
                good_analysis,
                _make_transient_error("rate_limit_error"),
                good_analysis,
            ]
        )

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(_SCORE_JD_PATH, new=mock_score),
            patch(_SENTRY_NEW_SCOPE_PATH, return_value=_noop_scope_cm()),
            patch(_SENTRY_CAPTURE_EXC_PATH),
            patch(_SENTRY_CAPTURE_MSG_PATH),
        ):
            from app.services.discovery import discovery_score_service
            # Should NOT raise — transient errors are swallowed per-posting.
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        assert mock_score.call_count == 3

    @pytest.mark.asyncio
    async def test_all_transient_error_kinds_trigger_continue(self) -> None:
        """Every transient failure kind causes a continue, not a raise."""
        for kind in _TRANSIENT_KINDS:
            user_id = uuid.uuid4()
            job = _make_job(user_id)

            mock_db = AsyncMock()
            mock_cm = AsyncMock()
            mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
            mock_cm.__aexit__ = AsyncMock(return_value=None)

            with (
                patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
                patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result([job]))),
                patch(
                    _SCORE_JD_PATH,
                    new=AsyncMock(side_effect=_make_transient_error(str(kind), kind)),
                ),
                patch(_SENTRY_NEW_SCOPE_PATH, return_value=_noop_scope_cm()),
                patch(_SENTRY_CAPTURE_EXC_PATH),
                patch(_SENTRY_CAPTURE_MSG_PATH),
            ):
                from app.services.discovery import discovery_score_service
                # None of these should raise out of score_user_inbox.
                await discovery_score_service.score_user_inbox(user_id, batch=10)

    @pytest.mark.asyncio
    async def test_sentry_tags_emitted_on_transient_failure(self) -> None:
        """Sentry capture_exception is called with structured tags on each per-row failure."""
        user_id = uuid.uuid4()
        job = _make_job(user_id)

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        scope_mock = MagicMock()
        scope_cm = MagicMock()
        scope_cm.__enter__ = MagicMock(return_value=scope_mock)
        scope_cm.__exit__ = MagicMock(return_value=False)

        err = _make_transient_error("overloaded_error")

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result([job]))),
            patch(_SCORE_JD_PATH, new=AsyncMock(side_effect=err)),
            patch(_SENTRY_NEW_SCOPE_PATH, return_value=scope_cm),
            patch(_SENTRY_CAPTURE_EXC_PATH) as mock_capture_exc,
            patch(_SENTRY_CAPTURE_MSG_PATH),
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        # capture_exception was called with the error
        mock_capture_exc.assert_called_once_with(err)
        # Scope tags were set
        scope_mock.set_tag.assert_any_call("discovery.score_error_type", "overloaded_error")
        scope_mock.set_tag.assert_any_call("discovery.score_retryable", "True")


class TestCircuitBreaker:
    @pytest.mark.asyncio
    async def test_three_consecutive_failures_trips_circuit_breaker(self) -> None:
        """3 consecutive transient failures abort the loop; Sentry warning emitted."""
        user_id = uuid.uuid4()
        # 5 jobs available — only 3 should be attempted before circuit break.
        jobs = [_make_job(user_id) for _ in range(5)]

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(
                _SCORE_JD_PATH,
                new=AsyncMock(side_effect=_make_transient_error("rate_limit_error")),
            ) as mock_score,
            patch(_SENTRY_NEW_SCOPE_PATH, return_value=_noop_scope_cm()),
            patch(_SENTRY_CAPTURE_EXC_PATH),
            patch(_SENTRY_CAPTURE_MSG_PATH) as mock_capture_msg,
        ):
            from app.services.discovery import discovery_score_service
            # Should NOT raise — circuit break is a graceful abort.
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        # Only 3 attempts (threshold) — loop aborted before the 4th.
        assert mock_score.call_count == 3
        # A warning message event was sent to Sentry.
        mock_capture_msg.assert_called_once()
        msg_arg = mock_capture_msg.call_args.args[0]
        assert "aborted" in msg_arg
        assert "rate_limit_error" in msg_arg

    @pytest.mark.asyncio
    async def test_consecutive_counter_resets_on_success(self) -> None:
        """A successful score resets the consecutive-failure counter.

        Pattern: fail, fail, succeed, fail, fail, fail → circuit breaks at
        the 3rd consecutive failure AFTER the reset (i.e., after the success).
        Total calls = 2 + 1 + 3 = 6.
        """
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(10)]

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        good_analysis = _make_analysis(cost=0.005)
        err = _make_transient_error("rate_limit_error")

        mock_score = AsyncMock(
            side_effect=[
                err,           # consecutive=1
                err,           # consecutive=2
                good_analysis, # reset → consecutive=0
                err,           # consecutive=1
                err,           # consecutive=2
                err,           # consecutive=3 → circuit break
            ]
        )

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(_SCORE_JD_PATH, new=mock_score),
            patch(_SENTRY_NEW_SCOPE_PATH, return_value=_noop_scope_cm()),
            patch(_SENTRY_CAPTURE_EXC_PATH),
            patch(_SENTRY_CAPTURE_MSG_PATH),
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        assert mock_score.call_count == 6

    @pytest.mark.asyncio
    async def test_circuit_breaker_emits_sentry_warning_with_last_code(self) -> None:
        """The Sentry warning message includes the failure code and attempt index."""
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(5)]

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        scope_mock = MagicMock()
        scope_cm = MagicMock()
        scope_cm.__enter__ = MagicMock(return_value=scope_mock)
        scope_cm.__exit__ = MagicMock(return_value=False)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(
                _SCORE_JD_PATH,
                new=AsyncMock(side_effect=_make_transient_error("overloaded_error")),
            ),
            patch(_SENTRY_NEW_SCOPE_PATH, return_value=scope_cm),
            patch(_SENTRY_CAPTURE_EXC_PATH),
            patch(_SENTRY_CAPTURE_MSG_PATH) as mock_capture_msg,
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id, batch=10)

        # Sentry warning event includes circuit-break tag
        scope_mock.set_tag.assert_any_call("discovery.circuit_break", "true")
        scope_mock.set_tag.assert_any_call(
            "discovery.circuit_break_code", "overloaded_error"
        )
        mock_capture_msg.assert_called_once()
        assert "overloaded_error" in mock_capture_msg.call_args.args[0]


class TestPermanentErrors:
    @pytest.mark.asyncio
    async def test_authentication_error_re_raises_immediately(self) -> None:
        """authentication_error is a config bug — loop re-raises without continuing."""
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(3)]

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(
                _SCORE_JD_PATH,
                new=AsyncMock(side_effect=_make_permanent_error("authentication_error")),
            ) as mock_score,
            patch(_SENTRY_NEW_SCOPE_PATH, return_value=_noop_scope_cm()),
            patch(_SENTRY_CAPTURE_EXC_PATH),
            patch(_SENTRY_CAPTURE_MSG_PATH),
        ):
            from app.services.discovery import discovery_score_service
            with pytest.raises(JobAnalysisError) as exc_info:
                await discovery_score_service.score_user_inbox(user_id, batch=10)

        # Only 1 attempt before the raise — remaining 2 jobs untouched.
        assert mock_score.call_count == 1
        assert exc_info.value.code == "authentication_error"
        assert exc_info.value.retryable is False

    @pytest.mark.asyncio
    async def test_invalid_request_error_re_raises_immediately(self) -> None:
        """invalid_request_error is a config bug — loop re-raises without continuing."""
        user_id = uuid.uuid4()
        jobs = [_make_job(user_id) for _ in range(3)]

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result(jobs))),
            patch(
                _SCORE_JD_PATH,
                new=AsyncMock(side_effect=_make_permanent_error("invalid_request_error")),
            ) as mock_score,
            patch(_SENTRY_NEW_SCOPE_PATH, return_value=_noop_scope_cm()),
            patch(_SENTRY_CAPTURE_EXC_PATH),
            patch(_SENTRY_CAPTURE_MSG_PATH),
        ):
            from app.services.discovery import discovery_score_service
            with pytest.raises(JobAnalysisError) as exc_info:
                await discovery_score_service.score_user_inbox(user_id, batch=10)

        assert mock_score.call_count == 1
        assert exc_info.value.code == "invalid_request_error"
        assert exc_info.value.retryable is False

    @pytest.mark.asyncio
    async def test_all_permanent_error_kinds_re_raise(self) -> None:
        """Every permanent failure kind triggers an immediate re-raise."""
        for kind in _PERMANENT_KINDS:
            user_id = uuid.uuid4()
            job = _make_job(user_id)

            mock_db = AsyncMock()
            mock_cm = AsyncMock()
            mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
            mock_cm.__aexit__ = AsyncMock(return_value=None)

            with (
                patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
                patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result([job]))),
                patch(
                    _SCORE_JD_PATH,
                    new=AsyncMock(side_effect=_make_permanent_error(str(kind), kind)),
                ),
                patch(_SENTRY_NEW_SCOPE_PATH, return_value=_noop_scope_cm()),
                patch(_SENTRY_CAPTURE_EXC_PATH),
                patch(_SENTRY_CAPTURE_MSG_PATH),
            ):
                from app.services.discovery import discovery_score_service
                with pytest.raises(JobAnalysisError) as exc_info:
                    await discovery_score_service.score_user_inbox(user_id, batch=10)

            assert exc_info.value.kind is kind
            assert exc_info.value.retryable is False

    @pytest.mark.asyncio
    async def test_sentry_capture_called_before_re_raise_on_permanent_error(self) -> None:
        """Sentry capture_exception fires even for permanent errors before re-raise."""
        user_id = uuid.uuid4()
        job = _make_job(user_id)

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        err = _make_permanent_error("authentication_error")

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(_PREFILTER_PATH, new=AsyncMock(return_value=_prefilter_result([job]))),
            patch(_SCORE_JD_PATH, new=AsyncMock(side_effect=err)),
            patch(_SENTRY_NEW_SCOPE_PATH, return_value=_noop_scope_cm()),
            patch(_SENTRY_CAPTURE_EXC_PATH) as mock_capture_exc,
            patch(_SENTRY_CAPTURE_MSG_PATH),
        ):
            from app.services.discovery import discovery_score_service
            with pytest.raises(JobAnalysisError):
                await discovery_score_service.score_user_inbox(user_id, batch=10)

        # Sentry was still notified even though we re-raised.
        mock_capture_exc.assert_called_once_with(err)


class TestPrefilterIntegration:
    """PR 4b: the score loop reads from the prefilter and emits per-pass Sentry tags."""

    @pytest.mark.asyncio
    async def test_score_loop_calls_prefilter_with_resolved_top_n(self) -> None:
        """``settings.discovery_score_top_n`` flows through to the prefilter call."""
        user_id = uuid.uuid4()
        job = _make_job(user_id)

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        analysis = _make_analysis(cost=0.005)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(
                _PREFILTER_PATH,
                new=AsyncMock(return_value=_prefilter_result([job])),
            ) as mock_prefilter,
            patch(_SCORE_JD_PATH, new=AsyncMock(return_value=analysis)),
            patch(_SENTRY_SET_TAG_PATH),
            patch.object(
                __import__(
                    "app.services.discovery.discovery_score_service",
                    fromlist=["settings"],
                ).settings,
                "discovery_score_top_n",
                15,
            ),
        ):
            from app.services.discovery import discovery_score_service
            # batch=50 is the legacy cap; top_n=15 should be the
            # effective value passed to the prefilter (min(top_n, batch)).
            await discovery_score_service.score_user_inbox(user_id, batch=50)

        assert mock_prefilter.await_args.kwargs["top_n"] == 15

    @pytest.mark.asyncio
    async def test_score_loop_caps_top_n_to_batch(self) -> None:
        """A caller's smaller ``batch`` caps ``discovery_score_top_n``.

        ``Settings`` bounds the env value to 1..1000, so the cap is exercised by
        patching the setting past that bound (as the settings object is mutable
        at runtime). ``_resolve_top_n`` returns ``min(top_n, batch)``.
        """
        user_id = uuid.uuid4()
        job = _make_job(user_id)

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(
                _PREFILTER_PATH,
                new=AsyncMock(return_value=_prefilter_result([job])),
            ) as mock_prefilter,
            patch(_SCORE_JD_PATH, new=AsyncMock(return_value=_make_analysis())),
            patch(_SENTRY_SET_TAG_PATH),
            patch.object(
                __import__(
                    "app.services.discovery.discovery_score_service",
                    fromlist=["settings"],
                ).settings,
                "discovery_score_top_n",
                10000,
            ),
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id, batch=20)

        # A top_n of 10000 is clamped down to batch=20.
        assert mock_prefilter.await_args.kwargs["top_n"] == 20

    @pytest.mark.asyncio
    async def test_score_loop_only_iterates_prefilter_rows(self) -> None:
        """The loop scores exactly the rows the prefilter returned, no more.

        Even when the legacy batch ceiling is higher than the prefilter
        output, the loop should stop at len(prefilter.rows). This is
        what produces the cost reduction.
        """
        user_id = uuid.uuid4()
        prefilter_jobs = [_make_job(user_id) for _ in range(3)]

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(
                _PREFILTER_PATH,
                new=AsyncMock(return_value=_prefilter_result(prefilter_jobs)),
            ),
            patch(
                _SCORE_JD_PATH,
                new=AsyncMock(return_value=_make_analysis()),
            ) as mock_score,
            patch(_SENTRY_SET_TAG_PATH),
        ):
            from app.services.discovery import discovery_score_service
            # batch=20 is plenty of headroom; only 3 prefilter rows
            # exist, so only 3 should be scored.
            await discovery_score_service.score_user_inbox(user_id, batch=20)

        assert mock_score.call_count == 3

    @pytest.mark.asyncio
    async def test_score_loop_sets_prefilter_branch_tag_on_sentry(self) -> None:
        """The per-pass tag ``discovery.score_prefilter_branch`` is set."""
        user_id = uuid.uuid4()
        job = _make_job(user_id)

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(
                _PREFILTER_PATH,
                new=AsyncMock(return_value=_prefilter_result([job], branch="fifo_fallback")),
            ),
            patch(_SCORE_JD_PATH, new=AsyncMock(return_value=_make_analysis())),
            patch(_SENTRY_SET_TAG_PATH) as mock_set_tag,
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id, batch=20)

        mock_set_tag.assert_any_call(
            "discovery.score_prefilter_branch", "fifo_fallback",
        )
        # top_n tag is set too — value depends on env but always present
        tag_keys = {call.args[0] for call in mock_set_tag.call_args_list}
        assert "discovery.score_prefilter_top_n" in tag_keys

    @pytest.mark.asyncio
    async def test_score_loop_skips_when_prefilter_returns_empty(self) -> None:
        """Empty prefilter result → score_jd is never called."""
        user_id = uuid.uuid4()

        mock_db = AsyncMock()
        mock_cm = AsyncMock()
        mock_cm.__aenter__ = AsyncMock(return_value=mock_db)
        mock_cm.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(_SESSION_LOCAL_PATH, return_value=mock_cm),
            patch(
                _PREFILTER_PATH,
                new=AsyncMock(return_value=_prefilter_result([])),
            ),
            patch(_SCORE_JD_PATH, new=AsyncMock()) as mock_score,
            patch(_SENTRY_SET_TAG_PATH),
        ):
            from app.services.discovery import discovery_score_service
            await discovery_score_service.score_user_inbox(user_id, batch=20)

        mock_score.assert_not_called()


class TestJobAnalysisErrorStructure:
    """Tests for JobAnalysisError field semantics and from_ai_failure() factory."""

    def test_default_is_retryable(self) -> None:
        """JobAnalysisError with no kwargs defaults to retryable=True, code=None."""
        err = JobAnalysisError("generic error")
        assert err.retryable is True
        assert err.code is None

    def test_retryable_false_when_explicit(self) -> None:
        err = JobAnalysisError("permanent", code="authentication_error", retryable=False)
        assert err.retryable is False
        assert err.code == "authentication_error"

    @pytest.mark.parametrize(
        ("sdk_error", "code", "retryable", "message"),
        [
            (_status_error(anthropic.RateLimitError, 429, "rate_limit_error"),
             "rate_limit_error", True, AI_BUSY_MESSAGE),
            (_status_error(anthropic.InternalServerError, 529, "overloaded_error"),
             "overloaded_error", True, AI_BUSY_MESSAGE),
            (anthropic.APIConnectionError(request=_ANTHROPIC_REQUEST),
             "connection_error", True, AI_BUSY_MESSAGE),
            (anthropic.APITimeoutError(request=_ANTHROPIC_REQUEST),
             "connection_error", True, AI_BUSY_MESSAGE),
            (_status_error(anthropic.AuthenticationError, 401, "authentication_error"),
             "authentication_error", False, AI_UNAVAILABLE_MESSAGE),
            (_status_error(anthropic.NotFoundError, 404, "not_found_error"),
             "not_found_error", False, AI_UNAVAILABLE_MESSAGE),
            # Billing never clears on its own: final, not "try again later".
            (_status_error(anthropic.PaymentRequiredError, 402, "billing_error"),
             "billing_error", False, AI_UNAVAILABLE_MESSAGE),
        ],
        ids=["rate-limit", "overloaded", "connection", "timeout", "auth", "not-found", "billing"],
    )
    def test_from_ai_failure_routes_on_the_shared_kind(
        self, sdk_error, code, retryable, message,
    ) -> None:
        """The classified Claude failure decides retryable; the message is our copy."""
        extraction_error = extraction_error_from_anthropic(sdk_error, log_prefix="test")
        wrapped = JobAnalysisError.from_ai_failure(extraction_error.kind, extraction_error.error_type)
        assert wrapped.code == code
        assert wrapped.kind is extraction_error.kind
        assert wrapped.retryable is retryable
        assert str(wrapped) == message
        assert "provider detail" not in str(wrapped)

    def test_from_ai_failure_unreadable_reply_is_retryable(self) -> None:
        """A reply that failed parsing (no kind) can succeed on the next pass."""
        wrapped = JobAnalysisError.from_ai_failure(None)
        assert wrapped.kind is None
        assert wrapped.retryable is True
