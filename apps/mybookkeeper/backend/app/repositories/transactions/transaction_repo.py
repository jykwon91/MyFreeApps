"""Transaction repository — basic CRUD operations.

List/filter queries:        transaction_list_repo
Bulk operations:            transaction_bulk_repo
Reconciliation/dedup:       transaction_reconciliation_repo
Tax-check category reads:   rental_finance_category_repo

All of these modules are re-exported here so existing callers
(`transaction_repo.<fn>`) continue to work without changes.
"""
import uuid

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.transaction import Transaction
from app.repositories.tax import tax_return_repo

# -- re-exports for back-compat ------------------------------------------
from app.repositories.transactions.transaction_list_repo import (
    count_to_review,
    find_by_vendor_for_retroactive,
    list_by_activity_ids,
    list_capital_improvement_amounts,
    list_distinct_categories,
    list_filtered,
    list_for_duplicate_scan,
    list_orphaned_tax_relevant,
    list_schedule_e_transaction_details,
    list_selection_refs,
    list_unassigned_tax_relevant,
    sum_schedule_e_by_property_line,
    totals_filtered,
)
from app.repositories.transactions.transaction_bulk_repo import (
    bulk_approve,
    bulk_delete,
    lock_retroactive_candidates,
    lock_live_transaction,
    lock_live_transactions,
    mark_deleted,
    response_loaders,
    soft_delete_transactions,
    create_transaction_document_link,
    delete_by_extraction_ids,
    lock_by_extraction_ids,
    get_existing_external_ids,
    get_linked_document_ids,
    soft_delete_by_document_id,
    transfer_document_links,
)
from app.repositories.transactions.rental_finance_category_repo import (
    count_by_category,
    distinct_property_ids_by_category,
    distinct_vendors_by_category,
    sum_counted_by_category,
)
from app.repositories.transactions.transaction_reconciliation_repo import (
    find_duplicate_by_vendor_date,
    find_duplicate_pairs,
    find_exact_duplicate,
    find_possible_match_by_date_amount,
    find_possible_match_by_payer_amount,
    mark_duplicate_reviewed,
    schedule_e_report,
    sum_by_category,
    sum_by_normalized_vendor_year,
    sum_expenses_by_year,
    summary_by_property,
)

__all__ = [
    # CRUD
    "find_by_external_id",
    "create",
    "create_transaction",
    "get_by_id",
    "update",
    "mark_deleted",
    "flush",
    # list
    "count_to_review",
    "find_by_vendor_for_retroactive",
    "list_by_activity_ids",
    "list_capital_improvement_amounts",
    "list_distinct_categories",
    "list_filtered",
    "list_for_duplicate_scan",
    "list_orphaned_tax_relevant",
    "list_schedule_e_transaction_details",
    "list_selection_refs",
    "list_unassigned_tax_relevant",
    "sum_schedule_e_by_property_line",
    "totals_filtered",
    # bulk
    "bulk_approve",
    "bulk_delete",
    "lock_retroactive_candidates",
    "lock_live_transaction",
    "lock_live_transactions",
    "soft_delete_transactions",
    "create_transaction_document_link",
    "delete_by_extraction_ids",
    "lock_by_extraction_ids",
    "get_existing_external_ids",
    "get_linked_document_ids",
    "soft_delete_by_document_id",
    "transfer_document_links",
    # reconciliation
    "count_by_category",
    "distinct_property_ids_by_category",
    "distinct_vendors_by_category",
    "find_duplicate_by_vendor_date",
    "find_duplicate_pairs",
    "find_exact_duplicate",
    "find_possible_match_by_date_amount",
    "find_possible_match_by_payer_amount",
    "mark_duplicate_reviewed",
    "schedule_e_report",
    "sum_by_category",
    "sum_counted_by_category",
    "sum_by_normalized_vendor_year",
    "sum_expenses_by_year",
    "summary_by_property",
]


async def find_by_external_id(
    db: AsyncSession,
    organization_id: uuid.UUID,
    external_source: str,
    external_id: str,
) -> Transaction | None:
    """Find a non-deleted transaction by external source and ID."""
    result = await db.execute(
        select(Transaction).where(
            Transaction.organization_id == organization_id,
            Transaction.external_source == external_source,
            Transaction.external_id == external_id,
            Transaction.deleted_at.is_(None),
        )
    )
    return result.scalar_one_or_none()


async def create(db: AsyncSession, transaction: Transaction) -> Transaction:
    db.add(transaction)
    await db.flush()
    await tax_return_repo.flag_unfiled_where_counted(db, [transaction])
    return transaction


async def create_transaction(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    is_manual: bool = False,
    **kwargs: object,
) -> Transaction:
    txn = Transaction(
        organization_id=organization_id,
        user_id=user_id,
        is_manual=is_manual,
        **kwargs,
    )
    db.add(txn)
    await db.flush()
    await tax_return_repo.flag_unfiled_where_counted(db, [txn])
    return txn


async def get_by_id(
    db: AsyncSession, transaction_id: uuid.UUID, organization_id: uuid.UUID
) -> Transaction | None:
    result = await db.execute(
        select(Transaction)
        .options(*response_loaders())
        .where(
            Transaction.id == transaction_id,
            Transaction.organization_id == organization_id,
        )
    )
    return result.scalar_one_or_none()


async def get_live_by_id(
    db: AsyncSession, transaction_id: uuid.UUID, organization_id: uuid.UUID
) -> Transaction | None:
    """The org's live transaction as committed now, unlocked and without what a response reads.

    For a read that decides what to lock; lock the row before acting on what it says.
    """
    result = await db.execute(
        select(Transaction).where(
            Transaction.id == transaction_id,
            Transaction.organization_id == organization_id,
            Transaction.deleted_at.is_(None),
        )
    )
    return result.scalar_one_or_none()


async def update(db: AsyncSession, transaction: Transaction) -> Transaction:
    await db.flush()
    return transaction


async def flush(db: AsyncSession) -> None:
    """Flush pending changes without committing (for mid-transaction reads)."""
    await db.flush()


async def hard_delete_by_id(
    db: AsyncSession,
    *,
    transaction_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> bool:
    """Hard-delete a transaction. Returns whether a row was deleted. Test
    cleanup only — production deletes go through ``mark_deleted``.
    """
    result = await db.execute(
        delete(Transaction).where(
            Transaction.id == transaction_id,
            Transaction.organization_id == organization_id,
        )
    )
    return (result.rowcount or 0) > 0
