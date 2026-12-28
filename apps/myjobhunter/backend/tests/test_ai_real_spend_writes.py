"""Real spend is counted once for every billed reply, whichever write fails, and the pre-call
ceiling check gives a superuser the whole ceiling and anyone else (or no account) the shared part.

Real Postgres; the Anthropic SDK is stubbed at ``create_with_backoff``.
"""
from __future__ import annotations

import logging
import uuid
from typing import Any
from unittest.mock import AsyncMock, patch

import anthropic
import pytest
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.repositories.daily_quota_repo import get_daily_usage, try_consume_daily_quota_amount, utc_today
from sqlalchemy import delete, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import (
    AI_GLOBAL_QUOTA_CODE,
    AI_MAX_CALL_WEIGHT,
    MICRO_USD_PER_USD,
    REAL_SPEND_BUCKET,
    AiCallKind,
    BackgroundAiJob,
)
from app.core.claude_cost import claude_cost_usd
from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.core.config import settings
from app.db.session import unit_of_work
from app.models.user.user import User
from app.services.ai_usage import ai_quota_service, real_spend_ledger
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.extraction import claude_service
from tests.ai_budget_fixtures import allowance_for, charge_for
from tests.fixture_types import UserFactory

_UNIT_USD = 0.05
_CEILING_USD = 10 * AI_MAX_CALL_WEIGHT * _UNIT_USD
_CEILING_MICRO = round(_CEILING_USD * MICRO_USD_PER_USD)
_RESERVED_USD = 2 * AI_MAX_CALL_WEIGHT * _UNIT_USD


@pytest.fixture(autouse=True)
async def _today_with_empty_counters(monkeypatch: pytest.MonkeyPatch, db: AsyncSession) -> None:
    monkeypatch.setattr(settings, "ai_estimated_cost_usd_per_unit", _UNIT_USD)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", _CEILING_USD)
    await db.execute(delete(DailyUsageCounter).where(DailyUsageCounter.day == utc_today()))
    await db.commit()


def _reply(text: str = "{}") -> anthropic.types.Message:
    return anthropic.types.Message.model_validate({
        "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-sonnet-4-6",
        "content": [{"type": "text", "text": text}], "stop_reason": "end_turn", "stop_sequence": None,
        "usage": {"input_tokens": 10_000, "output_tokens": 1_000},
    })


def _micro(message: anthropic.types.Message) -> int:
    return round(claude_cost_usd(message.usage) * MICRO_USD_PER_USD)


async def _real(db: AsyncSession) -> int:
    return await get_daily_usage(db, bucket=REAL_SPEND_BUCKET, today=utc_today())


async def _spend(micro_usd: int) -> None:
    async with unit_of_work() as db:
        await try_consume_daily_quota_amount(db, bucket=REAL_SPEND_BUCKET, cap=2**31 - 1, amount=micro_usd, day=utc_today())


async def _call(user_id: uuid.UUID, budget: Any, *, context_type: str = "job_analysis", create: Any) -> Any:
    with patch.object(claude_service, "create_with_backoff", create):
        return await claude_service.call_claude(
            system_prompt="s", user_content="u", context_type=context_type, user_id=user_id,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=budget,
        )


async def _user(db: AsyncSession, user_factory: UserFactory, *, superuser: bool) -> uuid.UUID:
    user_id = uuid.UUID((await user_factory())["id"])
    await db.execute(update(User).where(User.id == user_id).values(is_superuser=superuser))
    await db.commit()
    return user_id


# --- every billed reply is counted once ------------------------------------------------------------


async def test_a_reply_whose_log_row_cannot_save_is_still_counted(db: AsyncSession, user_factory: UserFactory) -> None:
    """The user deletes their account while a background parse is in flight: the log row's
    foreign key refuses, the error reaches the caller, and the billed reply still counts."""
    user_id = uuid.UUID((await user_factory())["id"])
    reply = _reply()

    async def _create(*_a: object, **_kw: object) -> anthropic.types.Message:
        async with unit_of_work() as session:
            await session.execute(delete(User).where(User.id == user_id))
        return reply

    with pytest.raises(Exception, match="extraction_logs"):
        await _call(
            user_id, allowance_for(user_id, BackgroundAiJob.RESUME_PARSE), context_type="resume_parse",
            create=AsyncMock(side_effect=_create),
        )
    assert await _real(db) == _micro(reply)


async def test_a_failed_reply_whose_log_row_cannot_save_is_still_counted(
    db: AsyncSession, user_factory: UserFactory, caplog: pytest.LogCaptureFixture,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    reply = _reply('{"cut off')
    with (
        patch.object(claude_service.extraction_log_repository, "create", AsyncMock(side_effect=RuntimeError("db down"))),
        caplog.at_level(logging.ERROR, logger=claude_service.logger.name),
        pytest.raises(ValueError),
    ):
        await _call(user_id, charge_for(user_id, AiCallKind.ANALYZE), create=AsyncMock(return_value=reply))
    assert await _real(db) == _micro(reply)
    assert "extraction_logs write failed while recording a job_analysis failure" in caplog.text
    assert "real-spend counter" not in caplog.text


async def test_a_real_spend_write_failure_on_a_failed_call_is_named_and_the_claude_error_kept(
    user_factory: UserFactory, caplog: pytest.LogCaptureFixture,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    with (
        patch.object(real_spend_ledger, "record", AsyncMock(side_effect=RuntimeError("counter down"))),
        caplog.at_level(logging.ERROR, logger=claude_service.logger.name),
        pytest.raises(ValueError),
    ):
        await _call(user_id, charge_for(user_id, AiCallKind.ANALYZE), create=AsyncMock(return_value=_reply('{"cut')))
    assert "real-spend counter write failed while recording a job_analysis failure" in caplog.text
    assert "extraction_logs write failed" not in caplog.text


async def test_a_real_spend_write_failure_on_success_fails_the_call(user_factory: UserFactory) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    with (
        patch.object(real_spend_ledger, "record", AsyncMock(side_effect=RuntimeError("counter down"))),
        pytest.raises(RuntimeError, match="counter down"),
    ):
        await _call(user_id, charge_for(user_id, AiCallKind.ANALYZE), create=AsyncMock(return_value=_reply()))


# --- the pre-call check gives each caller its own share ---------------------------------------------


@pytest.fixture
def _shared_part_spent(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_superuser_reserved_daily_spend_usd", _RESERVED_USD)


@pytest.mark.usefixtures("_shared_part_spent")
async def test_a_superuser_may_still_call_once_the_shared_part_is_spent(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    await _spend(_CEILING_MICRO - round(_RESERVED_USD * MICRO_USD_PER_USD))
    owner = await _user(db, user_factory, superuser=True)
    create = AsyncMock(return_value=_reply())
    await _call(owner, charge_for(owner, AiCallKind.ANALYZE), create=create)
    create.assert_awaited_once()


@pytest.mark.usefixtures("_shared_part_spent")
@pytest.mark.parametrize("who", ["ordinary", "no_account"])
async def test_anyone_else_is_refused_once_the_shared_part_is_spent(
    who: str, db: AsyncSession, user_factory: UserFactory,
) -> None:
    await _spend(_CEILING_MICRO - round(_RESERVED_USD * MICRO_USD_PER_USD))
    user_id = await _user(db, user_factory, superuser=False) if who == "ordinary" else uuid.uuid4()
    create = AsyncMock(return_value=_reply())
    with pytest.raises(AiQuotaExceeded) as refused:
        await ai_quota_service.refuse_past_real_ceiling(allowance_for(user_id, BackgroundAiJob.RESUME_PARSE))
    assert refused.value.code == AI_GLOBAL_QUOTA_CODE
    if who == "ordinary":
        with pytest.raises(AiQuotaExceeded):
            await _call(user_id, charge_for(user_id, AiCallKind.ANALYZE), create=create)
        create.assert_not_awaited()


@pytest.mark.usefixtures("_shared_part_spent")
async def test_a_superuser_is_refused_once_the_whole_ceiling_is_spent(db: AsyncSession, user_factory: UserFactory) -> None:
    await _spend(_CEILING_MICRO)
    owner = await _user(db, user_factory, superuser=True)
    with pytest.raises(AiQuotaExceeded):
        await ai_quota_service.refuse_past_real_ceiling(charge_for(owner, AiCallKind.ANALYZE))
