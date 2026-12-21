"""Which open rent receipts automatic sending may send now: the backoff, the cap and the queue filters.

Read-only; the claim that counts an attempt is ``pending_rent_receipt_repo.claim_for_send``.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from typing import Any

from sqlalchemy import ColumnElement, Select, and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.receipt_auto_send_constants import AUTO_SEND_RETRY_DELAYS, AUTO_SEND_SWEEP_SLACK
from app.models.leases.pending_rent_receipt import OPEN_RECEIPT_STATUSES, PendingRentReceipt
from app.models.organization.organization import Organization
from app.schemas.leases.auto_send_candidate import AutoSendCandidate


def retry_due(now: _dt.datetime) -> ColumnElement[bool]:
    """Never attempted, or past the backoff its attempts so far call for. Out of attempts is never due."""
    attempts = PendingRentReceipt.auto_send_attempts
    last = PendingRentReceipt.last_auto_send_attempt_at
    return or_(
        attempts == 0,
        *(
            and_(attempts == done, last <= now - delay + AUTO_SEND_SWEEP_SLACK)
            for done, delay in enumerate(AUTO_SEND_RETRY_DELAYS, start=1)
        ),
    )


def _auto_sendable(*, oldest_created_at: _dt.datetime, now: _dt.datetime) -> Select[tuple[Any, ...]]:
    """Open receipts of organizations with automatic sending on, queued since it was switched on.

    A receipt queued before that moment is never matched, so switching it on can't send the
    backlog; ``oldest_created_at`` leaves out receipts too old to send without the host seeing them.
    A ``pending`` receipt whose attempts are used up, or still inside its backoff at ``now``, is left out.
    """
    return (
        select(
            PendingRentReceipt.transaction_id,
            PendingRentReceipt.organization_id,
            PendingRentReceipt.user_id,
            PendingRentReceipt.applicant_id,
            PendingRentReceipt.period_start_date,
            PendingRentReceipt.period_end_date,
        )
        .join(Organization, Organization.id == PendingRentReceipt.organization_id)
        .where(
            Organization.receipt_auto_send_since.is_not(None),
            PendingRentReceipt.created_at >= Organization.receipt_auto_send_since,
            PendingRentReceipt.created_at >= oldest_created_at,
            PendingRentReceipt.status.in_(OPEN_RECEIPT_STATUSES),
            PendingRentReceipt.deleted_at.is_(None),
            # A ``sending`` row only gets settled against Gmail, which sends nothing: it is never
            # held back by the backoff or the cap (a settle that frees it can't claim it past them).
            or_(PendingRentReceipt.status == "sending", retry_due(now)),
        )
    )


async def get_auto_sendable(
    db: AsyncSession,
    *,
    transaction_id: uuid.UUID,
    organization_id: uuid.UUID,
    oldest_created_at: _dt.datetime,
    now: _dt.datetime,
) -> AutoSendCandidate | None:
    result = await db.execute(
        _auto_sendable(oldest_created_at=oldest_created_at, now=now).where(
            PendingRentReceipt.transaction_id == transaction_id,
            PendingRentReceipt.organization_id == organization_id,
        )
    )
    row = result.one_or_none()
    if row is None:
        return None
    return AutoSendCandidate.model_validate(row, from_attributes=True)


async def list_auto_sendable(
    db: AsyncSession, *, oldest_created_at: _dt.datetime, now: _dt.datetime, limit: int,
) -> list[AutoSendCandidate]:
    """Newest first: a receipt that stays blocked (a tenant with no email) is retried every sweep,
    so it must not crowd the ones just queued out of the batch."""
    result = await db.execute(
        _auto_sendable(oldest_created_at=oldest_created_at, now=now)
        .order_by(PendingRentReceipt.created_at.desc(), PendingRentReceipt.id)
        .limit(limit)
    )
    return [AutoSendCandidate.model_validate(row, from_attributes=True) for row in result.all()]
