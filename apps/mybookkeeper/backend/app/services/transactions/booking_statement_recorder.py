"""Saves a reservation from a payout statement, once per reservation code."""
import logging

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.booking_statement import BookingStatement
from app.repositories import booking_statement_repo

logger = logging.getLogger(__name__)


async def record_booking_statement(db: AsyncSession, statement: BookingStatement) -> None:
    """Save the reservation, or tie an existing one that has no payout to this one's.

    A year-end statement can save a reservation before its payout is known, and a
    payout can be deleted and read again. Either way the payout that comes in now
    is the one behind the reservation. A reservation that has its payout is left alone.
    """
    existing = await booking_statement_repo.find_by_res_code(db, statement.organization_id, statement.res_code)
    if existing is None:
        await booking_statement_repo.create(db, statement)
        return
    if await booking_statement_repo.has_live_transaction(db, existing):
        logger.warning("Skipped duplicate booking statement %s", statement.res_code)
        return
    await booking_statement_repo.take_payout(db, existing, statement)
