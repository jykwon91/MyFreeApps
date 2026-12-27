"""A learner flags a correction as wrong. Logs ids only (never transcript text).

The report is a WARNING log line the operator can search by turn id; the turn
and its corrections stay encrypted at rest, so triage means reading that turn
deliberately, not having its text copied into logs.
"""
from __future__ import annotations

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.tutor import tutor_turn_repository
from app.services.tutor.tutor_mappers import parse_corrections

logger = logging.getLogger(__name__)


class CorrectionNotFoundError(Exception):
    """The turn isn't the caller's, or has no correction at that position."""

    code = "correction_not_found"


async def report_correction(
    db: AsyncSession, user_id: uuid.UUID, turn_id: uuid.UUID, correction_index: int,
) -> None:
    turn = await tutor_turn_repository.get_by_id(db, turn_id, user_id)
    if turn is None:
        raise CorrectionNotFoundError
    stored = parse_corrections(turn)
    items = stored.get("items") if isinstance(stored, dict) else None
    if not isinstance(items, list) or correction_index >= len(items):
        raise CorrectionNotFoundError
    logger.warning(
        "correction reported by learner",
        extra={
            "user_id": str(user_id),
            "session_id": str(turn.session_id),
            "turn_id": str(turn_id),
            "correction_index": correction_index,
        },
    )
