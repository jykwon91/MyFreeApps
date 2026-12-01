"""Data access for an app's ``ClientErrorReport`` model (``ClientErrorReportMixin``)."""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import TypeVar

from sqlalchemy import ColumnElement, delete, func, literal, select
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


async def nth_newest_created_since(
    db: AsyncSession,
    report_model: type[ClientErrorReportMixin],
    since: datetime,
    *,
    signed_in: bool,
    n: int,
) -> datetime | None:
    """When the ``n``-th newest report created at or after ``since``, signed in or not, was created; None when there are fewer.

    Signed out, it reads ``ix_client_error_reports_signed_out_created_at``;
    signed in, ``ix_client_error_reports_created_at``. The scan stops at the
    ``n``-th row.

    Raises:
        ValueError: If ``n`` is less than 1.
    """
    if n < 1:
        raise ValueError(f"n must be at least 1, got {n}")
    signed = report_model.user_id.is_not(None) if signed_in else report_model.user_id.is_(None)
    return await db.scalar(
        select(report_model.created_at)
        .where(report_model.created_at >= since, signed)
        .order_by(report_model.created_at.desc())
        .offset(n - 1)
        .limit(1)
    )


async def count_signed_out_up_to(db: AsyncSession, report_model: type[ClientErrorReportMixin], limit: int) -> int:
    """Reports sent signed out, counted up to ``limit``.

    Served by ``ix_client_error_reports_user_id``, which holds NULLs too (Postgres
    prefers it here), or by ``ix_client_error_reports_signed_out_created_at``.
    """
    rows = select(literal(1)).where(report_model.user_id.is_(None)).limit(limit).subquery()
    return int(await db.scalar(select(func.count()).select_from(rows)) or 0)


async def delete_batch_created_before(
    db: AsyncSession, report_model: type[ClientErrorReportMixin], cutoff: datetime, batch_size: int,
) -> int:
    """Delete up to ``batch_size`` of the oldest reports created before ``cutoff``. Skips locked rows (``_delete_oldest``)."""
    return await _delete_oldest(db, report_model, report_model.created_at < cutoff, batch_size)


async def delete_oldest_signed_out(
    db: AsyncSession, report_model: type[ClientErrorReportMixin], count: int,
) -> int:
    """Delete up to ``count`` of the oldest reports sent signed out. Skips locked rows (``_delete_oldest``)."""
    return await _delete_oldest(db, report_model, report_model.user_id.is_(None), count)


async def _delete_oldest(
    db: AsyncSession, report_model: type[ClientErrorReportMixin], condition: ColumnElement[bool], limit: int,
) -> int:
    """Delete up to ``limit`` of the reports matching ``condition``, oldest ``created_at`` first (it is indexed).

    Rows another transaction is deleting are skipped (``FOR UPDATE SKIP
    LOCKED``), so two deletes at once split the work instead of waiting on each
    other, and can't deadlock. SQLite has no row locks and ignores the clause.
    On Postgres the batch is a MATERIALIZED CTE, so it is picked and locked
    exactly once, never re-run inside the delete's plan.
    """
    batch = (
        select(report_model.id)
        .where(condition)
        .order_by(report_model.created_at)
        .limit(limit)
        .with_for_update(skip_locked=True)
        .cte("batch")
        .prefix_with("MATERIALIZED", dialect="postgresql")
    )
    result = await db.execute(delete(report_model).where(report_model.id.in_(select(batch.c.id))))
    return result.rowcount if isinstance(result, CursorResult) else 0

