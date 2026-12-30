"""Daily quota for interactive AI calls: a per-user cap and a global spend ceiling.

Both counters live in the shared ``daily_usage_counters`` table and are consumed
with ``platform_shared``'s single-statement upsert, so concurrent requests can't
overshoot a cap. A call reserves its units on the user bucket, then its estimated
cost on the global bucket (fixed order, so concurrent calls can't deadlock on row
locks). Both run in one transaction of their own: a refused global reserve rolls
the user reserve back, and an accepted reservation commits before the Claude call
so a failed call can't un-spend it. A call refused before Claude ran is handed
back with ``refund``, which refuses a charge once the request has made a Claude call
(``claude_call_tracker``): nothing is refunded after Claude has been paid for.

Background discovery scoring reserves each posting the same way (``reserve_discovery_posting``):
a per-user discovery bucket and the same global bucket, so the ceiling and the kill switch cover it.

Real spend counts too: a reservation is refused once today's real Claude cost
(``real_spend_ledger``) plus the call's estimate would pass the caller's share of the ceiling.

The top ``AI_SUPERUSER_RESERVED_DAILY_SPEND_USD`` of the global ceiling is kept for superusers:
anyone else's reservation is refused once it would take the global bucket past the rest. The flag
is read from the user row inside the reservation transaction, never from the caller.

daily_usage_counters holds one row per bucket per day; the lifespan prunes days past
``DAILY_USAGE_RETENTION_DAYS`` at startup (``daily_usage_prune_service``).
"""
from __future__ import annotations

import logging
import uuid
from datetime import date, datetime, timezone

from platform_shared.repositories.daily_quota_repo import (
    release_daily_quota,
    try_consume_daily_quota_amount,
    utc_today,
)

from app.core.ai_features import ai_spend_allowed
from app.core.ai_quota_constants import (
    AI_CALL_WEIGHTS,
    AI_KIND_CONTEXT_TYPES,
    AI_DISABLED_CODE,
    AI_GLOBAL_QUOTA_CODE,
    AI_USER_QUOTA_CODE,
    DISCOVERY_BUCKET_PREFIX,
    DISCOVERY_SCORE_COST_MICRO_USD,
    GLOBAL_BUCKET,
    KNOWN_CONTEXT_TYPES,
    MICRO_USD_PER_USD,
    USER_BUCKET_PREFIX,
    AiCallKind,
    BackgroundAiJob,
)
from app.core.ai_quota_messages import (
    AI_DISABLED_MESSAGE,
    ai_capacity_message,
    ai_user_limit_message,
)
from app.core.config import settings
from app.db.session import unit_of_work
from app.repositories.user import user_repo
from app.services.ai_usage import ai_spend_reconciliation, claude_call_tracker, real_spend_ledger
from app.services.ai_usage.ai_budget import AiBudget
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.ai_usage.background_allowance import BackgroundAllowance
from app.services.ai_usage.retry_after import format_duration, seconds_until_utc_midnight

logger = logging.getLogger(__name__)

_disabled_logged = False


def user_bucket(user_id: uuid.UUID) -> str:
    return f"{USER_BUCKET_PREFIX}{user_id}"


def discovery_bucket(user_id: uuid.UUID) -> str:
    return f"{DISCOVERY_BUCKET_PREFIX}{user_id}"


class _CapReached(Exception):
    """Raised inside the reservation transaction so the user reservation rolls back."""

    def __init__(self, *, global_cap: bool) -> None:
        super().__init__()
        self.global_cap = global_cap


async def _consume_both(
    *, user_id: uuid.UUID, user_bucket_name: str, user_cap: int, user_amount: int, global_amount: int, day: date,
) -> None:
    """Reserve on the user bucket, then the global one, in one transaction; raise ``_CapReached``."""
    async with unit_of_work() as db:
        if not await try_consume_daily_quota_amount(
            db, bucket=user_bucket_name, cap=user_cap, amount=user_amount, day=day,
        ):
            raise _CapReached(global_cap=False)
        global_cap = _global_cap_micro_usd(superuser=await user_repo.is_superuser(db, user_id))
        if await real_spend_ledger.spent_micro_usd(db, day) + global_amount > global_cap:
            raise _CapReached(global_cap=True)
        if not await try_consume_daily_quota_amount(
            db, bucket=GLOBAL_BUCKET, cap=global_cap, amount=global_amount, day=day,
        ):
            raise _CapReached(global_cap=True)


def _global_cap_micro_usd(*, superuser: bool) -> int:
    """The whole ceiling for a superuser; for anyone else, the ceiling less the superusers' reserve."""
    reserved = 0.0 if superuser else settings.ai_superuser_reserved_daily_spend_usd
    return round((settings.ai_global_daily_spend_usd - reserved) * MICRO_USD_PER_USD)


def _log_switched_off_once() -> None:
    global _disabled_logged
    if not _disabled_logged:
        _disabled_logged = True
        logger.warning("ai quota: AI is switched off (AI_FEATURES_MODE=off or AI_GLOBAL_DAILY_SPEND_USD=0)")


async def reserve(user_id: uuid.UUID, kind: AiCallKind) -> AiQuotaCharge:
    """Charge one ``kind`` call to today's quotas, or raise :class:`AiQuotaExceeded`."""
    if not ai_spend_allowed(settings):
        _log_switched_off_once()
        raise AiQuotaExceeded(code=AI_DISABLED_CODE, message=AI_DISABLED_MESSAGE, retry_after_seconds=None)

    units = AI_CALL_WEIGHTS[kind]
    day = utc_today()
    retry_after = seconds_until_utc_midnight(datetime.now(timezone.utc))
    global_amount = units * round(settings.ai_estimated_cost_usd_per_unit * MICRO_USD_PER_USD)

    try:
        await _consume_both(
            user_id=user_id, user_bucket_name=user_bucket(user_id), user_cap=settings.ai_user_daily_units,
            user_amount=units, global_amount=global_amount, day=day,
        )
    except _CapReached as reached:
        if reached.global_cap:
            logger.warning("ai quota: GLOBAL daily spend ceiling reached kind=%s", kind.name)
            raise AiQuotaExceeded(
                code=AI_GLOBAL_QUOTA_CODE,
                message=ai_capacity_message(format_duration(retry_after)),
                retry_after_seconds=retry_after,
            ) from None
        logger.info("ai quota: user daily cap reached user_id=%s kind=%s", user_id, kind.name)
        raise AiQuotaExceeded(
            code=AI_USER_QUOTA_CODE,
            message=ai_user_limit_message(format_duration(retry_after)),
            retry_after_seconds=retry_after,
        ) from None
    await ai_spend_reconciliation.log_previous_day_once(day)
    tracker = claude_call_tracker.current()
    return AiQuotaCharge(
        user_id=user_id, kind=kind, day=day, user_bucket=user_bucket(user_id), user_units=units,
        global_amount=global_amount, tracker=tracker,
        claude_calls_at_reserve=tracker.calls_so_far() if tracker is not None else 0,
    )


async def refuse_past_real_ceiling(budget: AiBudget) -> None:
    """Raise the capacity :class:`AiQuotaExceeded` once today's real spend has reached this user's share.

    ``claude_service`` checks it right before every Claude call, after the budget check, so a job
    that started under the ceiling (a preparation's many rewrites, a discovery pass) stops at its
    next call: real spend passes the ceiling by at most the calls already sent. A charge whose own
    call never ran is handed back first (``refund`` keeps a spent one). The overshoot is bounded
    by the calls in flight: up to ``_PREFETCH_CONCURRENCY`` (5) for a preparation's prefetch, one
    for any other job, plus reservations made together (bounded by the estimate bucket).

    The refund state is read again after the ledger read: another call of the same request can
    refund the shared charge while this one waits on the database, and the caller's budget check
    ran before that wait. The caller notes its call with no ``await`` after this returns, so no
    refund can land between this check and the note.
    """
    day = utc_today()
    async with unit_of_work() as db:
        superuser = await user_repo.is_superuser(db, budget.user_id)
        spent = await real_spend_ledger.spent_micro_usd(db, day)
    if isinstance(budget, AiQuotaCharge) and budget.refund_state.refunded:
        logger.info(
            "ai quota: the charge was refunded during the ceiling check; call refused user_id=%s kind=%s",
            budget.user_id, budget.kind.value,
        )
        raise _ceiling_reached()
    if spent < _global_cap_micro_usd(superuser=superuser):
        return
    logger.warning("ai quota: real spend reached the daily ceiling; Claude call refused user_id=%s", budget.user_id)
    if isinstance(budget, AiQuotaCharge):
        await refund(budget)
    raise _ceiling_reached()


def _ceiling_reached() -> AiQuotaExceeded:
    retry_after = seconds_until_utc_midnight(datetime.now(timezone.utc))
    return AiQuotaExceeded(
        code=AI_GLOBAL_QUOTA_CODE, message=ai_capacity_message(format_duration(retry_after)),
        retry_after_seconds=retry_after,
    )


async def reserve_discovery_posting(
    user_id: uuid.UUID, *, user_cap_micro_usd: int,
) -> BackgroundAllowance | None:
    """Reserve one discovery scoring call: its allowance, or None when AI is off or either cap is spent.

    Each posting is reserved atomically right before its Claude call, so concurrent passes can
    not overshoot the user's discovery budget or the global ceiling. Nothing is refunded:
    the reservation is spent the moment scoring starts.
    """
    if not ai_spend_allowed(settings):
        _log_switched_off_once()
        return None
    day = utc_today()
    try:
        await _consume_both(
            user_id=user_id, user_bucket_name=discovery_bucket(user_id), user_cap=user_cap_micro_usd,
            user_amount=DISCOVERY_SCORE_COST_MICRO_USD, global_amount=DISCOVERY_SCORE_COST_MICRO_USD, day=day,
        )
    except _CapReached as reached:
        logger.info(
            "ai quota: discovery scoring stopped user_id=%s reason=%s",
            user_id, "global ceiling" if reached.global_cap else "user discovery budget",
        )
        return None
    await ai_spend_reconciliation.log_previous_day_once(day)
    return BackgroundAllowance(user_id=user_id, job=BackgroundAiJob.DISCOVERY_SCORE)


def _is_spent(charge: AiQuotaCharge) -> bool:
    """True when a Claude call that belongs to this charge's kind ran since it was taken, or when unknown."""
    if charge.tracker is None:
        return True
    covered = AI_KIND_CONTEXT_TYPES[charge.kind]
    return any(
        context_type in covered or context_type not in KNOWN_CONTEXT_TYPES
        for context_type in charge.tracker.types_since(charge.claude_calls_at_reserve)
    )


async def refund(charge: AiQuotaCharge) -> None:
    """Give back a charge for a call refused before Claude ran, against the day it was charged.

    A charge is spent, and kept, once a call of its kind has run since it was taken, or when it
    was taken outside a request (no tracker to say). Both are logged. A charge is refunded at most
    once: it is marked before the release, so a repeat can't hand back another reservation's units.
    """
    if charge.refund_state.refunded:
        # Expected: the pre-call ceiling check refunds a charge, then the route's own handler
        # refunds it again. Nothing is handed back twice.
        logger.debug(
            "ai quota: refund refused, already refunded user_id=%s kind=%s", charge.user_id, charge.kind.value,
        )
        return
    if _is_spent(charge):
        logger.info(
            "ai quota: refund refused, the charge is spent user_id=%s kind=%s", charge.user_id, charge.kind.value,
        )
        return
    charge.refund_state.refunded = True
    async with unit_of_work() as db:
        await release_daily_quota(
            db, bucket=charge.user_bucket, amount=charge.user_units, day=charge.day,
        )
        await release_daily_quota(
            db, bucket=GLOBAL_BUCKET, amount=charge.global_amount, day=charge.day,
        )
