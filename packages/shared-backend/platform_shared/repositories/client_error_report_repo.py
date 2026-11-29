"""Data access for an app's ``ClientErrorReport`` model (``ClientErrorReportMixin``)."""
from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession


def add(db: AsyncSession, report: Any) -> None:
    """Add the row to the session. The caller's transaction commits it."""
    db.add(report)


async def delete_created_before(db: AsyncSession, report_model: type[Any], cutoff: datetime) -> int:
    """Delete every report created before ``cutoff``. Reads ``ix_client_error_reports_created_at``."""
    result = await db.execute(delete(report_model).where(report_model.created_at < cutoff))
    return result.rowcount if isinstance(result, CursorResult) else 0


async def list_with_message_containing(db: AsyncSession, report_model: type[Any], text: str) -> list[Any]:
    """Reports whose message contains ``text``, oldest first. A scan: for tests and one-off lookups only."""
    result = await db.execute(
        select(report_model)
        .where(report_model.message.contains(text, autoescape=True))
        .order_by(report_model.created_at)
    )
    return list(result.scalars())


async def delete_with_message_containing(db: AsyncSession, report_model: type[Any], text: str) -> int:
    """Delete the reports whose message contains ``text``. A scan: for test cleanup only."""
    result = await db.execute(delete(report_model).where(report_model.message.contains(text, autoescape=True)))
    return result.rowcount if isinstance(result, CursorResult) else 0
