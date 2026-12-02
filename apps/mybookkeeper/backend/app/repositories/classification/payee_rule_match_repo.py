"""Rows a payee rule could file: the organization's live rows from that payee no person has filed."""
import uuid
from collections.abc import Sequence

from sqlalchemy import ColumnElement, Select, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.payee_keys import WORD_START
from app.core.tags import TRANSACTION_TYPE_TRANSFER
from app.core.transaction_statuses import NOT_MONEY_STATUSES
from app.models.transactions.transaction import Transaction


def _unfiled_from_payee(organization_id: uuid.UUID, normalized_pattern: str) -> list[ColumnElement[bool]]:
    return [
        Transaction.organization_id == organization_id,
        Transaction.deleted_at.is_(None),
        Transaction.filed_by_person_at.is_(None),
        Transaction.transaction_type != TRANSACTION_TYPE_TRANSFER,
        Transaction.status.notin_(NOT_MONEY_STATUSES),
        (WORD_START + Transaction.normalized_vendor).contains(WORD_START + normalized_pattern, autoescape=True),
    ]


def list_unfiled_from_payee_stmt(
    organization_id: uuid.UUID, normalized_pattern: str, *, limit: int, lock: bool,
) -> Select[tuple[Transaction]]:
    """The newest ``limit`` matching rows. Locked rows are taken in id order, as every transaction-locking path does."""
    matching = _unfiled_from_payee(organization_id, normalized_pattern)
    if not lock:
        return (
            select(Transaction).where(*matching)
            .order_by(Transaction.transaction_date.desc(), Transaction.id).limit(limit)
        )
    newest = (
        select(Transaction.id).where(*matching)
        .order_by(Transaction.transaction_date.desc(), Transaction.id).limit(limit)
    )
    # The conditions are asked again of the locked rows: one a sync filed, or a person
    # filed, in the meantime is left out.
    return (
        select(Transaction).where(Transaction.id.in_(newest), *matching)
        .order_by(Transaction.id).with_for_update(of=Transaction)
    )


async def list_unfiled_from_payee(
    db: AsyncSession,
    organization_id: uuid.UUID,
    normalized_pattern: str,
    *,
    limit: int,
    lock: bool = False,
) -> Sequence[Transaction]:
    """Rows whose normalized vendor has the rule's pattern starting at a word, as vendor rules match, newest first.

    ``lock`` holds them for an update, so a sync can't refile one at the same time.
    """
    result = await db.execute(list_unfiled_from_payee_stmt(organization_id, normalized_pattern, limit=limit, lock=lock))
    rows = list(result.scalars().all())
    # Locked rows come back in id order; the newest-first order callers see doesn't depend on ``lock``.
    rows.sort(key=lambda row: row.id)
    rows.sort(key=lambda row: row.transaction_date, reverse=True)
    return rows
