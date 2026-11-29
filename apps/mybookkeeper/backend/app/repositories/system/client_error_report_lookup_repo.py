"""Find and delete client error reports by their message, for the E2E spec of ``POST /errors``.

Scans: for test helpers only. A spec puts a unique marker in its error's message.
"""
from sqlalchemy import delete, select
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system.client_error_report import ClientErrorReport


async def list_with_message_containing(db: AsyncSession, text: str) -> list[ClientErrorReport]:
    """Reports whose message contains ``text``, oldest first."""
    result = await db.execute(
        select(ClientErrorReport)
        .where(ClientErrorReport.message.contains(text, autoescape=True))
        .order_by(ClientErrorReport.created_at)
    )
    return list(result.scalars())


async def delete_with_message_containing(db: AsyncSession, text: str) -> int:
    """Delete the reports whose message contains ``text``."""
    result = await db.execute(
        delete(ClientErrorReport).where(ClientErrorReport.message.contains(text, autoescape=True))
    )
    return result.rowcount if isinstance(result, CursorResult) else 0
