"""Read the dishes out of a spoken restaurant review with Claude Haiku.

The transcript goes to Claude once and is never stored: there is no table for it, and nothing here logs it or
the reply (only error codes, statuses, token counts and the number of dishes). The route is synchronous: the
phone is waiting on the answer, and it confirms each suggested dish itself before saving anything.

Each call first spends one of the day's ``extract`` units (committed on its own, so concurrent requests count).
A call that gives the owner no result (a provider error, an unreadable reply) gives the unit back.
"""
import logging
import uuid
from datetime import date

from platform_shared.extraction import ExtractionError, ExtractionNotConfiguredError
from platform_shared.repositories.daily_quota_repo import utc_today

from app.core.daily_cap_reached_error import DailyCapReachedError
from app.core.extraction_reply_error import ExtractionReplyError
from app.core.usage_bucket import UsageBucket
from app.db.session import unit_of_work
from app.schemas.food_log.dish_extraction_request import DishExtractionRequest
from app.schemas.food_log.dish_extraction_response import DishExtractionResponse
from app.services.extraction import extraction_client, extraction_failure, extraction_prompt
from app.services.extraction.extraction_reply_parser import parse_reply
from app.services.food_log import daily_cap_service

logger = logging.getLogger(__name__)


async def _charge(user_id: uuid.UUID) -> date:
    """Spend one unit of today's cap, committed on its own; returns the day it was spent on."""
    day = utc_today()
    async with unit_of_work() as db:
        if not await daily_cap_service.try_charge(db, user_id, UsageBucket.EXTRACT):
            raise DailyCapReachedError
    return day


async def _refund(user_id: uuid.UUID, day: date) -> None:
    async with unit_of_work() as db:
        await daily_cap_service.release(db, user_id, UsageBucket.EXTRACT, day)


async def extract(user_id: uuid.UUID, request: DishExtractionRequest) -> DishExtractionResponse:
    """The dishes in ``request.transcript``. Raises ``DailyCapReachedError`` or ``DishExtractionError``."""
    day = await _charge(user_id)
    place_name = (request.place_name or "").strip() or None
    try:
        response = await extraction_client.request_extraction(
            extraction_prompt.SYSTEM_PROMPT, extraction_prompt.build_user_text(request.transcript, place_name),
        )
        result = parse_reply(response.data)
    except (ExtractionNotConfiguredError, ExtractionError, ExtractionReplyError) as exc:
        await _refund(user_id, day)
        raise extraction_failure.to_error(exc, user_id) from exc
    except Exception:
        # Anything unexpected (a failed read, a crash): the owner got nothing, so the unit goes back.
        await _refund(user_id, day)
        raise
    logger.info(
        "dish extraction ok: user_id=%s dishes=%d input_tokens=%d output_tokens=%d",
        user_id, len(result.dishes), response.input_tokens, response.output_tokens,
    )
    return result
