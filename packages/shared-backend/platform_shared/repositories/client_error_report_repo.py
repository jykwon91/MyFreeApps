"""Data access for an app's ``ClientErrorReport`` model (``ClientErrorReportMixin``)."""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import TypeVar

from sqlalchemy import delete, func, literal, select
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.db.models.client_error_report import ClientErrorReportMixin

ReportT = TypeVar("ReportT", bound=ClientErrorReportMixin)


async def list_for_user(db: AsyncSession, report_model: type[ReportT], user_id: uuid.UUID) -> list[ReportT]:
    """The reports sent while signed in as ``user_id``, oldest first, for their data export. Reads ``ix_client_error_reports_user_id``."""
    result = await db.execute(
        select(report_model).where(report_model.user_id == user_id).order_by(report_model.created_at, report_model.id)
    )
    return list(result.scalars().all())


def add(db: AsyncSession, report: ClientErrorReportMixin) -> None:
    """Add the row to the session. The caller's transaction commits it."""
    db.add(report)


async def count_created_since(
    db: AsyncSession,
    report_model: type[ClientErrorReportMixin],
    since: datetime,
    *,
    signed_in: bool,
    limit: int,
) -> int:
    """Reports created at or after ``since``, signed in or not, counted up to ``limit``.

    Reads ``ix_client_error_reports_created_at``; the limit bounds the scan to
    what the caller compares against.
    """
    signed = report_model.user_id.is_not(None) if signed_in else report_model.user_id.is_(None)
    rows = select(literal(1)).where(report_model.created_at >= since, signed).limit(limit).subquery()
    return int(await db.scalar(select(func.count()).select_from(rows)) or 0)


async def count_up_to(db: AsyncSession, report_model: type[ClientErrorReportMixin], limit: int) -> int:
    """Every stored report, counted up to ``limit``."""
    rows = select(literal(1)).select_from(report_model).limit(limit).subquery()
    return int(await db.scalar(select(func.count()).select_from(rows)) or 0)


async def delete_batch_created_before(
    db: AsyncSession, report_model: type[ClientErrorReportMixin], cutoff: datetime, batch_size: int,
) -> int:
    """Delete up to ``batch_size`` of the oldest reports created before ``cutoff``.

    Rows another transaction is deleting are skipped (``FOR UPDATE SKIP
    LOCKED``), so two prunes at once split the work instead of waiting on each
    other. SQLite has no row locks and ignores the clause.
    """
    batch = (
        select(report_model.id)
        .where(report_model.created_at < cutoff)
        .order_by(report_model.created_at)
        .limit(batch_size)
        .with_for_update(skip_locked=True)
    )
    result = await db.execute(delete(report_model).where(report_model.id.in_(batch)))
    return result.rowcount if isinstance(result, CursorResult) else 0

