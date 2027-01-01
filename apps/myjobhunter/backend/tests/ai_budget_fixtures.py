"""Budgets for tests that call a Claude-reaching service directly, below the route or job that mints them."""
from __future__ import annotations

import uuid

from platform_shared.repositories.daily_quota_repo import utc_today

from app.core.ai_quota_constants import AiCallKind, BackgroundAiJob
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from app.services.ai_usage.background_allowance import BackgroundAllowance


def allowance_for(user_id: uuid.UUID, job: BackgroundAiJob) -> BackgroundAllowance:
    return BackgroundAllowance(user_id=user_id, job=job)


def charge_for(user_id: uuid.UUID, kind: AiCallKind) -> AiQuotaCharge:
    """A charge as ``reserve`` would return it, with nothing written to the quota tables."""
    return AiQuotaCharge(
        user_id=user_id, kind=kind, day=utc_today(), user_bucket=f"test:{user_id}", user_units=0,
        global_amount=0, tracker=None, claude_calls_at_reserve=0,
    )
