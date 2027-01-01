import uuid
from datetime import datetime, timezone

from platform_shared.repositories.audited_writes import delete_rows, lock_rows
from sqlalchemy import ColumnElement, Select, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.sql.base import ExecutableOption

from app.core.bank_linked import is_bank_linked
from app.core.transaction_statuses import COUNTED_STATUS, DUPLICATE_STATUS, REVIEWABLE_STATUSES
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_document import TransactionDocument
from app.models.extraction.extraction import Extraction
from app.repositories.leases import pending_rent_receipt_repo
from app.repositories.tax import tax_return_repo
from app.repositories.transactions import attribution_repo
from app.repositories.transactions.property_allocation import filed_for_approval
from app.repositories.transactions.retroactive_filters import retroactive_row_filters


def _live_org_transactions_for_update_stmt(
    organization_id: uuid.UUID, *criteria: ColumnElement[bool],
) -> Select[tuple[Transaction]]:
    """The org's live transactions matching the criteria, locked in id order and reloaded.

    Each call takes its rows in id order, so callers that lock a set in one call queue instead of
    deadlocking; locks taken in separate calls are not ordered against each other.
    ``populate_existing`` refreshes rows already in the session, so checks made on them after
    the lock see the committed values, not what the session read earlier. Pending edits are
    flushed first by autoflush, so callers must not hold edits the database can't take yet.
    It also resets relationships this statement doesn't load, so a row that will be serialized
    for a response and is already in the session must be locked again with ``response_loaders()``
    (``lock_live_transaction`` does), or reading them after the session closes will fail.
    """
    return (
        select(Transaction)
        .where(
            Transaction.organization_id == organization_id,
            Transaction.deleted_at.is_(None),
            *criteria,
        )
        .order_by(Transaction.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )


def live_transactions_for_update_stmt(
    transaction_ids: list[uuid.UUID], organization_id: uuid.UUID, *criteria: ColumnElement[bool],
) -> Select[tuple[Transaction]]:
    """The org's live transactions among the ids, locked in id order."""
    return _live_org_transactions_for_update_stmt(
        organization_id, Transaction.id.in_(transaction_ids), *criteria,
    )


def live_transactions_for_document_for_update_stmt(
    document_id: uuid.UUID, organization_id: uuid.UUID,
) -> Select[tuple[Transaction]]:
    """The org's live transactions extracted from the document, locked in id order.

    Extractions are matched by subquery so the lock covers transaction rows only.
    """
    return _live_org_transactions_for_update_stmt(
        organization_id,
        Transaction.extraction_id.in_(
            select(Extraction.id).where(
                Extraction.document_id == document_id,
                Extraction.organization_id == organization_id,
            )
        ),
    )


async def lock_live_transactions(
    db: AsyncSession, transaction_ids: list[uuid.UUID], organization_id: uuid.UUID,
) -> list[Transaction]:
    """Lock and return the org's live transactions among the ids, in id order."""
    result = await db.execute(live_transactions_for_update_stmt(transaction_ids, organization_id))
    return list(result.scalars().all())


def response_loaders() -> tuple[ExecutableOption, ...]:
    """What ``TransactionRead`` reads beyond the row itself, loaded up front so it can be built once the session is closed."""
    return (
        selectinload(Transaction.extraction).selectinload(Extraction.document),
        selectinload(Transaction.linked_documents).selectinload(TransactionDocument.document),
    )


async def lock_live_transaction(
    db: AsyncSession, transaction_id: uuid.UUID, organization_id: uuid.UUID,
) -> Transaction | None:
    """Lock the org's live transaction and return it ready to serialize, or None when it is missing, deleted or another org's."""
    stmt = live_transactions_for_update_stmt([transaction_id], organization_id).options(*response_loaders())
    return (await db.execute(stmt)).scalar_one_or_none()


def retroactive_candidates_for_update_stmt(
    transaction_ids: list[uuid.UUID], organization_id: uuid.UUID,
) -> Select[tuple[Transaction]]:
    """The ids' live rows a rule may still rewrite, locked in id order and reloaded."""
    return live_transactions_for_update_stmt(transaction_ids, organization_id, *retroactive_row_filters())


async def lock_retroactive_candidates(
    db: AsyncSession, transaction_ids: list[uuid.UUID], organization_id: uuid.UUID,
) -> list[Transaction]:
    """Lock the ids a rule is about to rewrite, keeping only rows still eligible.

    A row hand-filed, re-scoped to personal or deleted since the read drops out
    of the result. Callers must not hold unflushed edits to the ids they pass:
    the reload relies on autoflush.
    """
    result = await db.execute(retroactive_candidates_for_update_stmt(transaction_ids, organization_id))
    return list(result.scalars().all())


def apply_soft_delete(transaction: Transaction, now: datetime) -> None:
    """Set the soft-delete columns without flushing."""
    transaction.deleted_at = now
    transaction.status = DUPLICATE_STATUS


async def mark_deleted(db: AsyncSession, transaction: Transaction) -> None:
    await soft_delete_transactions(db, [transaction])


async def soft_delete_transactions(db: AsyncSession, transactions: list[Transaction]) -> None:
    """Soft-delete already-locked rows with one shared timestamp and one flush.

    Every delete path (single, bulk, keep/merge duplicates, document delete) ends here, so this is
    where a deleted payment's pending rent receipt is dismissed — it must not stay listed or sendable,
    where its Payment Review card is dismissed, and where a return the deleted rows counted towards is marked out of date.
    """
    await tax_return_repo.flag_unfiled_where_counted(db, transactions)
    now = datetime.now(timezone.utc)
    for txn in transactions:
        apply_soft_delete(txn, now)
    await db.flush()
    for organization_id in {txn.organization_id for txn in transactions}:
        await pending_rent_receipt_repo.dismiss_pending_for_transactions(
            db,
            transaction_ids=[t.id for t in transactions if t.organization_id == organization_id],
            organization_id=organization_id,
            dismissed_at=now,
        )
        await attribution_repo.dismiss_pending_for_transactions(
            db,
            transaction_ids=[t.id for t in transactions if t.organization_id == organization_id],
            organization_id=organization_id,
            dismissed_at=now,
        )


async def bulk_approve(
    db: AsyncSession, transaction_ids: list[uuid.UUID], organization_id: uuid.UUID
) -> int:
    """Approve the reviewable transactions among the ids that are filed: under a property, split, or personal.

    Changes go through the ORM (not a bulk UPDATE) so the audit listener sees each row,
    exactly as it does for a single approve.
    """
    rows = (await db.execute(live_transactions_for_update_stmt(
        transaction_ids,
        organization_id,
        filed_for_approval(),
        Transaction.status.in_(REVIEWABLE_STATUSES),
    ))).scalars().all()
    for txn in rows:
        txn.status = COUNTED_STATUS
    await db.flush()
    await tax_return_repo.flag_unfiled_where_counted(db, rows)
    return len(rows)


async def bulk_delete(
    db: AsyncSession, transaction_ids: list[uuid.UUID], organization_id: uuid.UUID
) -> list[uuid.UUID]:
    """Soft-delete the org's live transactions among the ids as a single delete does (same columns, via ``apply_soft_delete``).

    Returns the ids actually deleted; the rest were unknown, in another org or already deleted.
    """
    rows = await lock_live_transactions(db, transaction_ids, organization_id)
    await soft_delete_transactions(db, rows)
    return [txn.id for txn in rows]


async def lock_by_extraction_ids(
    db: AsyncSession, extraction_ids: list[uuid.UUID], organization_id: uuid.UUID,
) -> list[Transaction]:
    """Every transaction these extractions booked, deleted ones included, locked and freshly read."""
    if not extraction_ids:
        return []
    return await lock_rows(
        db,
        Transaction,
        Transaction.extraction_id.in_(extraction_ids),
        Transaction.organization_id == organization_id,
    )


async def delete_by_extraction_ids(
    db: AsyncSession,
    extraction_ids: list[uuid.UUID],
    organization_id: uuid.UUID,
) -> int:
    """Hard-delete transactions linked to given extraction IDs. For clean re-extract.

    Call before deleting the extractions: that empties the link this goes by.
    """
    if not extraction_ids:
        return 0
    deleted = await delete_rows(
        db,
        Transaction,
        Transaction.extraction_id.in_(extraction_ids),
        Transaction.organization_id == organization_id,
    )
    await tax_return_repo.flag_unfiled_where_counted(db, deleted)
    return len(deleted)


async def soft_delete_by_document_id(
    db: AsyncSession,
    document_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> tuple[list[Transaction], list[Transaction]]:
    """Soft-delete the transactions linked to a document via extractions, keeping bank-linked ones.

    Lock order: the caller locks the document first (``FOR NO KEY UPDATE``), then this locks the
    transactions in id order. ``keep_transaction``/``merge_transactions`` lock transactions and then insert
    ``TransactionDocument`` rows, whose FK takes ``FOR KEY SHARE`` on the document; ``FOR NO KEY UPDATE``
    doesn't conflict with that, so the two orders can't deadlock. Rows are changed through the ORM, so the
    audit listener records each one.
    ``kept`` also has the bank rows the document only filled, which hang off it by a link.
    Returns ``(deleted, kept)`` for UX confirmation.
    """
    result = await db.execute(live_transactions_for_document_for_update_stmt(document_id, organization_id))
    deleted: list[Transaction] = []
    kept: list[Transaction] = []
    for txn in result.scalars().all():
        (kept if is_bank_linked(txn.external_source, txn.external_id) else deleted).append(txn)
    await soft_delete_transactions(db, deleted)
    kept_ids = [t.id for t in kept]
    filled = await db.execute(
        select(Transaction)
        .join(TransactionDocument, TransactionDocument.transaction_id == Transaction.id)
        .where(
            TransactionDocument.document_id == document_id,
            Transaction.organization_id == organization_id,
            Transaction.deleted_at.is_(None),
            Transaction.id.not_in(kept_ids),
        )
    )
    kept.extend(t for t in filled.scalars().all() if is_bank_linked(t.external_source, t.external_id))
    return deleted, kept


async def get_existing_external_ids(
    db: AsyncSession,
    organization_id: uuid.UUID,
    external_source: str,
    external_ids: list[str | None],
) -> set[str | None]:
    """Return the subset of external_ids that already exist for this org/source."""
    if not external_ids:
        return set()
    result = await db.execute(
        select(Transaction.external_id).where(
            Transaction.organization_id == organization_id,
            Transaction.external_source == external_source,
            Transaction.external_id.in_(external_ids),
        )
    )
    return {row[0] for row in result.all()}


async def get_linked_document_ids(
    db: AsyncSession, transaction_ids: list[uuid.UUID],
) -> dict[uuid.UUID, list[uuid.UUID]]:
    """Get linked document IDs for a set of transactions."""
    if not transaction_ids:
        return {}
    stmt = select(
        TransactionDocument.transaction_id,
        TransactionDocument.document_id,
    ).where(TransactionDocument.transaction_id.in_(transaction_ids))
    rows = (await db.execute(stmt)).all()
    result: dict[uuid.UUID, list[uuid.UUID]] = {}
    for txn_id, doc_id in rows:
        result.setdefault(txn_id, []).append(doc_id)
    return result


async def create_transaction_document_link(
    db: AsyncSession,
    transaction_id: uuid.UUID,
    document_id: uuid.UUID,
    extraction_id: uuid.UUID | None,
    link_type: str,
) -> None:
    """Link the document to the transaction, once: two items of one document can match one row."""
    existing = await db.execute(
        select(TransactionDocument.id).where(
            TransactionDocument.transaction_id == transaction_id,
            TransactionDocument.document_id == document_id,
        )
    )
    if existing.first() is not None:
        return
    link = TransactionDocument(
        transaction_id=transaction_id,
        document_id=document_id,
        extraction_id=extraction_id,
        link_type=link_type,
    )
    db.add(link)


async def transfer_document_links(
    db: AsyncSession,
    from_transaction_id: uuid.UUID,
    to_transaction_id: uuid.UUID,
) -> None:
    """Transfer all document links from one transaction to another (for keep action).

    Skips links where the target already has a link to the same document (uq_txn_doc).
    """
    existing_doc_ids = {
        row[0]
        for row in (
            await db.execute(
                select(TransactionDocument.document_id).where(
                    TransactionDocument.transaction_id == to_transaction_id,
                )
            )
        ).all()
    }

    stmt = select(TransactionDocument).where(
        TransactionDocument.transaction_id == from_transaction_id,
    )
    links = (await db.execute(stmt)).scalars().all()
    for link in links:
        if link.document_id not in existing_doc_ids:
            new_link = TransactionDocument(
                transaction_id=to_transaction_id,
                document_id=link.document_id,
                extraction_id=link.extraction_id,
                link_type=link.link_type,
            )
            db.add(new_link)
