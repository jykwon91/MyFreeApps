"""A Claude call's logged and returned cost counts its cache tokens, and the log keeps them."""
import uuid
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch

import anthropic
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.claude_retry_constants import WORKER_CLAUDE_RETRY
from app.models.system.extraction_log import ExtractionLog
from app.services.extraction import claude_service
from app.core.ai_quota_constants import AiCallKind
from tests.ai_budget_fixtures import charge_for

# A warm-cache call: the prompt prefix is read from cache, a little new input follows.
_USAGE = anthropic.types.Usage.model_validate({
    "input_tokens": 200, "output_tokens": 100,
    "cache_creation_input_tokens": 0, "cache_read_input_tokens": 10_000,
})
_EXPECTED_COST = Decimal("0.0051")


def _reply() -> anthropic.types.Message:
    return anthropic.types.Message.model_validate({
        "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-sonnet-4-6",
        "content": [{"type": "text", "text": '{"ok": true}'}],
        "stop_reason": "end_turn", "stop_sequence": None,
        "usage": _USAGE.model_dump(),
    })


@pytest.mark.asyncio
async def test_logged_and_returned_cost_include_cache_tokens(db: AsyncSession, user_factory) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    create = AsyncMock(return_value=_reply())
    client = MagicMock(messages=MagicMock(create=create))

    with patch.object(claude_service, "_get_client", return_value=client):
        meta = await claude_service.call_claude_with_meta(
            system_prompt="p", user_content="u", context_type="jd_parse",
            user_id=user_id, retry_policy=WORKER_CLAUDE_RETRY,
            budget=charge_for(user_id, AiCallKind.PARSE_JD),
        )

    assert meta["cost_usd"] == _EXPECTED_COST
    row = (await db.execute(select(ExtractionLog).where(ExtractionLog.user_id == user_id))).scalar_one()
    assert float(row.cost_usd) == float(_EXPECTED_COST)
    assert (row.cache_read_tokens, row.cache_write_tokens) == (10_000, 0)


@pytest.mark.asyncio
async def test_record_log_stores_cache_write_tokens_and_their_cost(db: AsyncSession, user_factory) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    message = anthropic.types.Message.model_validate({
        "id": "msg_2", "type": "message", "role": "assistant", "model": "claude-sonnet-4-6",
        "content": [{"type": "text", "text": "{}"}], "stop_reason": "end_turn", "stop_sequence": None,
        "usage": {
            "input_tokens": 200, "output_tokens": 100,
            "cache_creation_input_tokens": 10_000, "cache_read_input_tokens": 0,
        },
    })

    await claude_service._record_log(
        user_id=user_id, context_id=None, context_type="jd_parse", message=message,
        duration_ms=1, status="success", error_message=None,
    )

    row = (await db.execute(select(ExtractionLog).where(ExtractionLog.user_id == user_id))).scalar_one()
    assert (row.cache_read_tokens, row.cache_write_tokens) == (0, 10_000)
    assert float(row.cost_usd) == 0.0396  # 0.0006 input + 0.0015 output + 0.0375 cache write
