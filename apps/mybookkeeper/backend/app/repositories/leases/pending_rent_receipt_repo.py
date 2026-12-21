"""Repository for ``pending_rent_receipts``.

All write operations scope to both ``transaction_id`` and ``organization_id``
(via the linked transaction) to prevent IDOR attacks.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from typing import Any

from platform_shared.repositories.audited_writes import update_rows
from sqlalchemy import ColumnElement, Select, and_, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.core.receipt_auto_send_constants import AUTO_SEND_RETRY_DELAYS, AUTO_SEND_SWEEP_SLACK
from app.models.applicants.applicant import Applicant
from app.models.inquiries.inquiry import Inquiry
from app.models.leases.pending_rent_receipt import OPEN_RECEIPT_STATUSES, PendingRentReceipt
from app.models.leases.signed_lease import SignedLease
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.schemas.leases.auto_send_candidate import AutoSendCandidate
from app.schemas.leases.pending_receipt_list_row import PendingReceiptListRow


async def get_by_transaction_id(
    db: AsyncSession,
    transaction_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> PendingRentReceipt | None:
    """Return the pending receipt row for a transaction, scoped to the org."""
    result = await db.execute(
        select(PendingRentReceipt).where(
            PendingRentReceipt.transaction_id == transaction_id,
            PendingRentReceipt.organization_id == organization_id,
            PendingRentReceipt.deleted_at.is_(None),
        )
    )
    return result.scalar_one_or_none()


async def get_by_id(
    db: AsyncSession,
    receipt_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> PendingRentReceipt | None:
    result = await db.execute(
        select(PendingRentReceipt).where(
            PendingRentReceipt.id == receipt_id,
            PendingRentReceipt.organization_id == organization_id,
            PendingRentReceipt.deleted_at.is_(None),
        )
    )
    return result.scalar_one_or_none()


def _open_rows(organization_id: uuid.UUID, user_id: uuid.UUID) -> Select[tuple[Any, ...]]:
    """Receipts still waiting on the host: ``pending`` and ``sending``.

    ``sending`` rows stay listed so a send whose outcome was unknown can be
    retried — the retry is what checks Gmail and settles the row.

    The tenant is read org-wide with its owner, so the service can tell a
    teammate's tenant from a deleted one. The lease is read as the requesting
    user, as ``send_receipt`` reads it.
    """
    has_lease = (
        select(SignedLease.id)
        .where(
            SignedLease.applicant_id == Transaction.applicant_id,
            SignedLease.user_id == user_id,
            SignedLease.organization_id == organization_id,
            SignedLease.deleted_at.is_(None),
        )
        .exists()
    )
    return (
        select(
            PendingRentReceipt.id.label("id"),
            PendingRentReceipt.transaction_id.label("transaction_id"),
            PendingRentReceipt.applicant_id.label("applicant_id"),
            PendingRentReceipt.signed_lease_id.label("signed_lease_id"),
            PendingRentReceipt.period_start_date.label("period_start_date"),
            PendingRentReceipt.period_end_date.label("period_end_date"),
            PendingRentReceipt.status.label("status"),
            PendingRentReceipt.sent_at.label("sent_at"),
            PendingRentReceipt.sent_via_attachment_id.label("sent_via_attachment_id"),
            PendingRentReceipt.created_at.label("created_at"),
            PendingRentReceipt.auto_send_attempts.label("auto_send_attempts"),
            Transaction.amount.label("amount"),
            Transaction.transaction_date.label("transaction_date"),
            Transaction.payer_name.label("payer_name"),
            Transaction.payment_method.label("payment_method"),
            Transaction.vendor.label("vendor"),
            Transaction.applicant_id.is_not(None).label("attributed"),
            Applicant.user_id.label("tenant_owner_id"),
            Applicant.legal_name.label("tenant_name"),
            Applicant.contact_email.label("contact_email"),
            Inquiry.inquirer_email.label("inquirer_email"),
            has_lease.label("has_lease"),
            PendingRentReceipt.send_message_id.label("send_message_id"),
            PendingRentReceipt.send_claimed_at.label("send_claimed_at"),
            PendingRentReceipt.sender_gmail_address.label("sender_gmail_address"),
        )
        .join(
            Transaction,
            and_(
                Transaction.id == PendingRentReceipt.transaction_id,
                Transaction.organization_id == organization_id,
                Transaction.deleted_at.is_(None),
            ),
        )
        .outerjoin(
            Applicant,
            and_(
                Applicant.id == Transaction.applicant_id,
                Applicant.organization_id == organization_id,
                Applicant.deleted_at.is_(None),
            ),
        )
        .outerjoin(
            Inquiry,
            and_(
                Inquiry.id == Applicant.inquiry_id,
                Inquiry.organization_id == organization_id,
                Inquiry.deleted_at.is_(None),
            ),
        )
        .where(
            PendingRentReceipt.organization_id == organization_id,
            PendingRentReceipt.status.in_(OPEN_RECEIPT_STATUSES),
            PendingRentReceipt.deleted_at.is_(None),
        )
    )


async def list_open(
    db: AsyncSession,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    *,
    limit: int = 100,
    offset: int = 0,
) -> list[PendingReceiptListRow]:
    """One page of open receipts, newest first."""
    result = await db.execute(
        _open_rows(organization_id, user_id)
        .order_by(PendingRentReceipt.created_at.desc(), PendingRentReceipt.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return [PendingReceiptListRow.model_validate(dict(r._mapping)) for r in result.all()]


async def get_open_by_transaction_id(
    db: AsyncSession,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    transaction_id: uuid.UUID,
) -> PendingReceiptListRow | None:
    """The open receipt for one payment, as ``list_open`` lists it; None when it isn't open."""
    result = await db.execute(
        _open_rows(organization_id, user_id).where(PendingRentReceipt.transaction_id == transaction_id)
    )
    row = result.one_or_none()
    return PendingReceiptListRow.model_validate(dict(row._mapping)) if row is not None else None


async def count_open(
    db: AsyncSession,
    organization_id: uuid.UUID,
) -> int:
    """Rows ``list_open`` returns: still to send, or a send still to confirm."""
    result = await db.execute(
        select(func.count())
        .select_from(PendingRentReceipt)
        .join(
            Transaction,
            and_(
                Transaction.id == PendingRentReceipt.transaction_id,
                Transaction.organization_id == organization_id,
                Transaction.deleted_at.is_(None),
            ),
        )
        .where(
            PendingRentReceipt.organization_id == organization_id,
            PendingRentReceipt.status.in_(OPEN_RECEIPT_STATUSES),
            PendingRentReceipt.deleted_at.is_(None),
        )
    )
    return result.scalar_one()


async def create_idempotent(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
    transaction_id: uuid.UUID,
    applicant_id: uuid.UUID,
    signed_lease_id: uuid.UUID | None,
    period_start_date: _dt.date,
    period_end_date: _dt.date,
) -> PendingRentReceipt:
    """Create a pending receipt, or return the existing one if already present.

    Idempotent on ``transaction_id`` — the UNIQUE constraint means there can
    only ever be one row per transaction.
    """
    existing = await get_by_transaction_id(db, transaction_id, organization_id)
    if existing is not None:
        return existing

    row = PendingRentReceipt(
        user_id=user_id,
        organization_id=organization_id,
        transaction_id=transaction_id,
        applicant_id=applicant_id,
        signed_lease_id=signed_lease_id,
        period_start_date=period_start_date,
        period_end_date=period_end_date,
        status="pending",
    )
    db.add(row)
    await db.flush()
    return row


async def claim_for_send(
    db: AsyncSession,
    *,
    transaction_id: uuid.UUID,
    organization_id: uuid.UUID,
    send_message_id: str,
    sender_gmail_address: str,
    claimed_at: _dt.datetime,
    automatic: bool,
) -> PendingRentReceipt | None:
    """Move a ``pending`` row to ``sending``; return it, or None if not pending.

    The row is claimed under its row lock, so of two concurrent claims exactly one matches.
    ``automatic`` claims are counted (``auto_send_attempts``) for the backoff; a host's own send isn't.
    """
    criteria = (
        PendingRentReceipt.transaction_id == transaction_id,
        PendingRentReceipt.organization_id == organization_id,
        PendingRentReceipt.status == "pending",
        PendingRentReceipt.deleted_at.is_(None),
    )
    values: dict[str, object] = {
        "status": "sending",
        "send_message_id": send_message_id,
        "send_claimed_at": claimed_at,
        "sender_gmail_address": sender_gmail_address,
        "sent_via_attachment_id": None,
        "updated_at": claimed_at,
    }
    if automatic:
        # The sweep chose this receipt from a list it read earlier: a send that ran meanwhile may have
        # used an attempt, so the cap and the backoff are checked again here, under the row lock.
        criteria = (*criteria, _retry_due(claimed_at))
        # Read under the lock the claim then takes, so the count can't be bumped twice for one claim.
        attempts = (await db.execute(
            select(PendingRentReceipt.auto_send_attempts).where(*criteria).with_for_update()
        )).scalar_one_or_none()
        if attempts is None:
            return None
        values["auto_send_attempts"] = attempts + 1
        values["last_auto_send_attempt_at"] = claimed_at
    changed = await update_rows(db, PendingRentReceipt, *criteria, values=values)
    return changed[0] if changed else None


def _held_by(
    receipt_id: uuid.UUID, organization_id: uuid.UUID, send_message_id: str,
) -> tuple[ColumnElement[bool], ...]:
    return (
        PendingRentReceipt.id == receipt_id,
        PendingRentReceipt.organization_id == organization_id,
        PendingRentReceipt.status == "sending",
        PendingRentReceipt.send_message_id == send_message_id,
    )


async def set_attempt_attachment(
    db: AsyncSession,
    *,
    receipt_id: uuid.UUID,
    organization_id: uuid.UUID,
    send_message_id: str,
    attachment_id: uuid.UUID,
) -> bool:
    changed = await update_rows(
        db,
        PendingRentReceipt,
        *_held_by(receipt_id, organization_id, send_message_id),
        values={"sent_via_attachment_id": attachment_id},
    )
    return len(changed) == 1


async def mark_sent_if_claimed(
    db: AsyncSession,
    *,
    receipt_id: uuid.UUID,
    organization_id: uuid.UUID,
    send_message_id: str,
    sent_at: _dt.datetime,
) -> bool:
    """``sending`` → ``sent``, only while this attempt still holds the claim."""
    changed = await update_rows(
        db,
        PendingRentReceipt,
        *_held_by(receipt_id, organization_id, send_message_id),
        values={"status": "sent", "sent_at": sent_at, "updated_at": sent_at},
    )
    return len(changed) == 1


async def release_claim(
    db: AsyncSession,
    *,
    receipt_id: uuid.UUID,
    organization_id: uuid.UUID,
    send_message_id: str,
    released_at: _dt.datetime,
) -> bool:
    """``sending`` → ``pending``, only while this attempt still holds the claim.

    Keyed on the attempt's Message-ID so a late release can never undo a
    newer attempt.
    """
    changed = await update_rows(
        db,
        PendingRentReceipt,
        *_held_by(receipt_id, organization_id, send_message_id),
        values={
            "status": "pending",
            "send_message_id": None,
            "send_claimed_at": None,
            "sender_gmail_address": None,
            "sent_via_attachment_id": None,
            "updated_at": released_at,
        },
    )
    return len(changed) == 1


async def mark_dismissed_if_pending(
    db: AsyncSession,
    *,
    transaction_id: uuid.UUID,
    organization_id: uuid.UUID,
    dismissed_at: _dt.datetime,
) -> bool:
    """``pending`` → ``dismissed``; False if the row isn't pending (e.g. mid-send)."""
    changed = await update_rows(
        db,
        PendingRentReceipt,
        PendingRentReceipt.transaction_id == transaction_id,
        PendingRentReceipt.organization_id == organization_id,
        PendingRentReceipt.status == "pending",
        PendingRentReceipt.deleted_at.is_(None),
        values={"status": "dismissed", "updated_at": dismissed_at},
    )
    return len(changed) == 1


async def dismiss_pending_for_transactions(
    db: AsyncSession,
    *,
    transaction_ids: list[uuid.UUID],
    organization_id: uuid.UUID,
    dismissed_at: _dt.datetime,
) -> int:
    """``pending`` → ``dismissed`` for every receipt of the given (just deleted) transactions.

    A ``sending`` row is left alone — an attempt is in flight and settles itself.
    Returns how many receipts were dismissed.
    """
    if not transaction_ids:
        return 0
    changed = await update_rows(
        db,
        PendingRentReceipt,
        PendingRentReceipt.transaction_id.in_(transaction_ids),
        PendingRentReceipt.organization_id == organization_id,
        PendingRentReceipt.status == "pending",
        PendingRentReceipt.deleted_at.is_(None),
        values={"status": "dismissed", "updated_at": dismissed_at},
    )
    return len(changed)


async def mark_dismissed_if_claimed(
    db: AsyncSession,
    *,
    receipt_id: uuid.UUID,
    organization_id: uuid.UUID,
    send_message_id: str,
    dismissed_at: _dt.datetime,
) -> bool:
    """``sending`` → ``dismissed``, only while the claim is still the one checked.

    For a claim that can't be settled because Gmail now holds another account.
    The claim's Message-ID, address and PDF stay as the record of the attempt.
    """
    changed = await update_rows(
        db,
        PendingRentReceipt,
        *_held_by(receipt_id, organization_id, send_message_id),
        values={"status": "dismissed", "updated_at": dismissed_at},
    )
    return len(changed) == 1


async def move_to_transaction(
    db: AsyncSession,
    *,
    from_transaction_id: uuid.UUID,
    to_transaction_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> bool:
    """Repoint a removed duplicate's receipt, in any status, at the row that replaces it.

    A sent receipt must stay on record against the surviving payment so it isn't
    sent twice, and an open one stays sendable. Nothing moves when the target
    already has a receipt row (one per transaction); the removed row's open
    receipt is then dismissed with it.
    """
    target = aliased(PendingRentReceipt)
    changed = await update_rows(
        db,
        PendingRentReceipt,
        PendingRentReceipt.transaction_id == from_transaction_id,
        PendingRentReceipt.organization_id == organization_id,
        PendingRentReceipt.deleted_at.is_(None),
        ~exists().where(target.transaction_id == to_transaction_id),
        values={"transaction_id": to_transaction_id},
    )
    return len(changed) == 1


def _retry_due(now: _dt.datetime) -> ColumnElement[bool]:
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
            or_(PendingRentReceipt.status == "sending", _retry_due(now)),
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
