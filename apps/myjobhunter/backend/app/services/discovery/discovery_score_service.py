"""Discovery scoring loop — runs after a fetch cycle to rate new postings.

After ``discovery_fetch_service.fetch_source`` upserts new rows, this
loop calls the two-stage prefilter
(``discovery_prefilter_service.rank_unscored_for_user``) to narrow the
candidate set, then calls the shared ``job_analysis_service.score_discovered_job()``
against the operator's profile snapshot for each remaining row, and
persists the score + reasoning back onto the ``discovered_jobs`` row.

Two-stage scoring (PR 4b)
=========================

Before PR 4b, the loop iterated every unscored row in
``discovered_at DESC`` order until the daily budget ran out. At
500-2000 postings/day per user this hit the per-user budget cap fast
and silently dropped the tail.

Now the prefilter narrows the candidate set to ``top_n=20`` rows
(default; tunable via ``settings.discovery_score_top_n``) before this
loop ever calls Anthropic. The cosine-similarity ranking ensures the
operator's budget is spent on the postings most likely to be a good
fit; the budget cap and circuit-breaker still apply on top.

Cost guard
==========

Each scoring call reserves $0.04 (``DISCOVERY_SCORE_COST_MICRO_USD``: with cache tokens priced, a
20-posting pass averages about $0.022 and a cold-cache call costs up to about $0.042; see the
constant for the measurement). To bound
runaway cost we:

1. Prefilter to top-N by cosine similarity (PR 4b).
2. Cap how many postings we score per cycle (``DEFAULT_SCORE_BATCH``;
   acts as a safety ceiling even if the prefilter returns more).
3. Reserve each posting right before its Claude call (``ai_quota_service.reserve_discovery_posting``):
   one atomic step against a per-user discovery bucket (the per-user daily budget) and the
   global daily spend bucket, so concurrent passes cannot overshoot either, the global ceiling
   covers this background spend, and ``AI_GLOBAL_DAILY_SPEND_USD=0`` stops it.
4. The hard ceiling lives in env (``DISCOVERY_DAILY_BUDGET_USD_HARD_CAP``,
   default $2.00). The per-user setting may not exceed this.

Error handling and circuit-breaker
===================================

Transient Anthropic errors (``rate_limit_error``, ``overloaded_error``,
``api_error``, ``connection_error``) are treated as per-row failures:

- Each failure increments the consecutive-failure counter.
- If three rows in a row fail, the loop aborts with a Sentry warning
  so the operator can diagnose from the dashboard alone, without grepping
  logs. Remaining rows stay with ``score IS NULL`` — the next scheduled
  pass picks them up.

Claude failures whose shared kind is not transient (credentials, a
missing model, a rejected request) indicate a configuration bug — the loop
fails-loud immediately by re-raising, so a broken deploy doesn't
silently produce zero scores forever.

Non-Anthropic failures (validation errors, malformed JSON; ``kind`` is
None on JobAnalysisError) are counted as per-row failures toward the
circuit-breaker so a single bad posting doesn't abort the batch.

Sentry tags emitted on every failure:

- ``discovery.score_error_type``  — Anthropic ``error.type`` or ``None``
- ``discovery.score_error_message`` — first 200 chars of the error message
- ``discovery.score_attempt_index`` — 0-based index of the failed posting

Async + isolated session
========================

Because this is invoked as a FastAPI ``BackgroundTask`` after the
/refresh response is sent, it runs WITHOUT the request's DB session.
We open a fresh ``AsyncSessionLocal`` here so DB work is owned by the
loop and cleaned up cleanly.

If the FastAPI process restarts mid-loop, unscored postings just stay
unscored. The next /refresh picks them up because the prefilter
re-ranks by ``score IS NULL`` and the loop is idempotent (only writes
``score`` when it was previously NULL).
"""
from __future__ import annotations

import logging
import uuid

import sentry_sdk

from app.core.ai_quota_constants import MICRO_USD_PER_USD
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.repositories.discovery import discovery_prefilter_repository
from app.services.ai_usage import ai_access_service, ai_quota_service
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.discovery import discovery_prefilter_service
from app.services.job_analysis.job_analysis_error import JobAnalysisError
from app.mappers.posting_facts_mapper import discovered_job_to_posting_facts
from app.services.job_analysis.job_analysis_service import score_discovered_job

logger = logging.getLogger(__name__)


DEFAULT_SCORE_BATCH = 20

# Abort the scoring loop after this many consecutive failures so a
# sustained Anthropic outage doesn't waste the full batch budget and
# spams logs. Remaining rows stay unscored for the next pass.
_CIRCUIT_BREAKER_THRESHOLD = 3


async def score_user_inbox(user_id: uuid.UUID, *, batch: int = DEFAULT_SCORE_BATCH) -> None:
    """Score up to ``top_n`` prefiltered postings for ``user_id``.

    The prefilter (``discovery_prefilter_service.rank_unscored_for_user``)
    selects the top N candidates by cosine similarity to the user's
    profile embedding (or by ``discovered_at DESC`` when the user has
    no profile embedding yet). This loop then scores each via Anthropic.

    ``batch`` is the legacy upper bound on per-pass scoring — kept as a
    safety ceiling. The prefilter's ``top_n`` (default 20) is the real
    governor; in practice ``min(top_n, batch)`` rows are scored.

    Stops early when the per-user daily budget or the global spend ceiling is exhausted. Per-row
    transient failures are logged + counted toward the circuit-breaker;
    one bad posting does not abort the rest of the batch unless three
    consecutive rows fail (circuit-breaker trips).

    Permanent config-bug errors (``authentication_error``,
    ``invalid_request_error``) are re-raised immediately — a deploy with
    a broken API key should fail loud, not silently produce zero scores.

    Designed to run as a FastAPI ``BackgroundTask`` after /refresh
    returns. No-op when there are no eligible postings, AI is switched off or the budget
    is already spent.
    """
    if not await ai_access_service.ai_allowed_for_user_id(user_id):
        # Listings stay unscored for a user outside private testing; no Claude call.
        logger.info("Discovery scoring skipped: AI features not enabled for user_id=%s", user_id)
        return

    daily_cap_micro_usd = round(_resolve_daily_budget() * MICRO_USD_PER_USD)
    top_n = _resolve_top_n(batch)

    # Candidates are read in a short session that closes before the loop, so
    # nothing sits idle in a transaction across Claude calls. Each posting is
    # then scored with no session open and saved in its own short transaction.
    async with AsyncSessionLocal() as db:
        prefilter_result = (
            await discovery_prefilter_service.rank_unscored_for_user(
                db, user_id, top_n=top_n,
            )
        )
        candidates = prefilter_result.rows
        if not candidates:
            return

        # Attach per-pass Sentry tags so the operator can filter by branch
        # and top_n in the dashboard. The tags live on the current scope
        # so any per-row failure inherits them.
        sentry_sdk.set_tag(
            "discovery.score_prefilter_branch", prefilter_result.branch,
        )
        sentry_sdk.set_tag(
            "discovery.score_prefilter_top_n", str(top_n),
        )

        logger.info(
            "discovery score: starting user=%s candidates=%d "
            "prefilter_branch=%s prefilter_eligible=%d",
            user_id,
            len(candidates),
            prefilter_result.branch,
            prefilter_result.eligible_count,
        )

    scored = 0
    budget_hits = False
    consecutive_failures = 0
    last_failure_code: str | None = None

    for attempt_index, job in enumerate(candidates):
        if not await _is_still_scorable(user_id, job.id):
            # Expired or triaged since the prefilter read: nothing to charge for.
            logger.info(
                "discovery score: skipping posting no longer scorable user=%s job=%s",
                user_id, job.id,
            )
            continue

        allowance = await ai_quota_service.reserve_discovery_posting(
            user_id, user_cap_micro_usd=daily_cap_micro_usd,
        )
        if allowance is None:
            budget_hits = True
            break

        try:
            analysis = await score_discovered_job(
                user_id,
                job.id,
                jd_text=job.description or job.title,
                source_url=job.source_url,
                extracted_hint={
                    "title": job.title,
                    "company": job.company_name,
                    "location": job.location,
                },
                facts=discovered_job_to_posting_facts(job),
                budget=allowance,
            )
        except AiQuotaExceeded:
            # Real spend reached the ceiling while this pass ran: stop, as for a spent budget.
            budget_hits = True
            break
        except JobAnalysisError as exc:
            _emit_sentry_failure(
                exc=exc,
                user_id=user_id,
                job_id=job.id,
                attempt_index=attempt_index,
            )

            # A Claude failure no retry can fix (credentials, missing model,
            # rejected request) is a config bug — fail-loud so the operator
            # sees a crash on the next Sentry alert instead of a silent
            # zero-score inbox. The BackgroundTask runner will log the
            # exception; the current iteration's remaining rows stay
            # unscored for the next pass.
            if exc.kind is not None and not exc.kind.is_transient:
                logger.error(
                    "discovery score: permanent error — aborting loop "
                    "user=%s job=%s code=%s err=%s",
                    user_id, job.id, exc.code, exc,
                )
                raise

            # Transient failure — count toward the circuit-breaker.
            consecutive_failures += 1
            last_failure_code = exc.code
            logger.warning(
                "discovery score: transient failure user=%s job=%s "
                "code=%s consecutive=%d err=%s",
                user_id, job.id, exc.code, consecutive_failures, exc,
            )

            if consecutive_failures >= _CIRCUIT_BREAKER_THRESHOLD:
                _emit_circuit_break_warning(
                    user_id=user_id,
                    consecutive=consecutive_failures,
                    last_code=last_failure_code,
                    attempt_index=attempt_index,
                )
                break

            continue

        # Claude answered — reset the consecutive-failure counter.
        consecutive_failures = 0
        last_failure_code = None
        if analysis is None:
            # Removed or scored elsewhere while Claude ran; nothing was saved. Its
            # reservation stays spent, as the call was paid for.
            continue
        scored += 1

    logger.info(
        "discovery score: complete user=%s scored=%d budget_hit=%s",
        user_id, scored, budget_hits,
    )


async def _is_still_scorable(user_id: uuid.UUID, job_id: uuid.UUID) -> bool:
    """Re-check the posting in its own short session, before its reservation."""
    async with AsyncSessionLocal() as db:
        return await discovery_prefilter_repository.is_still_scorable(db, user_id, job_id)


def _emit_sentry_failure(
    *,
    exc: JobAnalysisError,
    user_id: uuid.UUID,
    job_id: uuid.UUID,
    attempt_index: int,
) -> None:
    """Capture a per-row scoring failure to Sentry with structured tags.

    Tags are specific enough to filter by error type in the Sentry dashboard
    without grepping logs — operators can diagnose a scoring outage from
    Sentry alone (per feedback_check_sentry_first.md).
    """
    with sentry_sdk.new_scope() as scope:
        scope.set_tag("discovery.score_error_type", str(exc.code or "unknown"))
        scope.set_tag(
            "discovery.score_error_message",
            str(exc)[:200],
        )
        scope.set_tag("discovery.score_attempt_index", str(attempt_index))
        scope.set_tag("discovery.score_retryable", str(exc.retryable))
        scope.set_extra("user_id", str(user_id))
        scope.set_extra("job_id", str(job_id))
        sentry_sdk.capture_exception(exc)


def _emit_circuit_break_warning(
    *,
    user_id: uuid.UUID,
    consecutive: int,
    last_code: str | None,
    attempt_index: int,
) -> None:
    """Emit a Sentry warning event when the circuit-breaker trips.

    This is a separate event (not an exception) because the loop is aborting
    gracefully — remaining rows stay unscored for the next pass.  The warning
    is detectable in Sentry dashboards for alerting on sustained outages.
    """
    with sentry_sdk.new_scope() as scope:
        scope.set_tag("discovery.circuit_break", "true")
        scope.set_tag("discovery.circuit_break_code", str(last_code or "unknown"))
        scope.set_tag("discovery.circuit_break_at_index", str(attempt_index))
        scope.set_extra("user_id", str(user_id))
        scope.set_extra("consecutive_failures", consecutive)
        sentry_sdk.capture_message(
            f"discovery score loop aborted: {consecutive} consecutive failures, "
            f"type={last_code or 'unknown'}",
            level="warning",
        )
    logger.warning(
        "discovery score: circuit breaker tripped user=%s "
        "consecutive=%d last_code=%s — remaining postings deferred to next pass",
        user_id, consecutive, last_code,
    )


def _resolve_top_n(batch: int) -> int:
    """Resolve the effective prefilter top-N for this pass.

    The prefilter respects ``settings.discovery_score_top_n`` (default
    20) but never exceeds the legacy ``batch`` ceiling — so a misconfigured
    env (e.g. ``DISCOVERY_SCORE_TOP_N=10000``) can't bypass the per-pass
    safety cap. Returns the smaller of the two, clamped to >= 1 so an
    operator setting 0 or negative doesn't silently disable scoring.
    """
    raw = getattr(settings, "discovery_score_top_n", 20)
    try:
        value = int(raw)
    except (TypeError, ValueError):
        value = 20
    if value < 1:
        value = 20
    return min(value, batch)


def _resolve_daily_budget() -> float:
    """The per-user daily discovery budget in USD: the smaller of the setting and its hard cap.

    Both settings are range-checked when the app boots (see ``Settings``).
    """
    return min(settings.discovery_daily_budget_usd, settings.discovery_daily_budget_usd_hard_cap)
