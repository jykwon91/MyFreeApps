"""Dedup resolution service — acts on DedupDecision from dedup_service.

Handles: create, skip, replace, review.
Links documents via transaction_documents junction table.
"""
import logging
import uuid
from dataclasses import replace
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.bank_linked import is_bank_linked
from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL
from app.core.tax_total_inputs import tax_total_inputs
from app.mappers.property_split_mapper import copied_shares
from app.models.transactions.transaction import Transaction
from app.repositories import extraction_repo, tax_return_repo, transaction_repo
from app.services.extraction.dedup_bank_fill import fill_empty_from_document, why_not_filled
from app.services.extraction.dedup_category_carry import carry_category
from app.services.extraction.dedup_service import DedupDecision
from app.services.transactions.category_tax_fields import settle_tax_relevant, tax_vote
from app.services.transactions.filed_by_person import carry_filed_by_person
from app.services.transactions.personal_transfer_status import carry_personal_transfer, set_status
from app.services.transactions.placement_precedence import placement_rank
from app.services.transactions.row_invariants import enforce_row_invariants_in_batch

logger = logging.getLogger(__name__)


def handle_amount_conflict(existing: Transaction, new_amount: Decimal | None) -> None:
    """Flag an existing transaction for review when a new source reports a different amount."""
    if new_amount is not None and existing.amount != abs(new_amount):
        set_status(existing, "needs_review")
        review_fields = list(existing.review_fields or [])
        if "amount" not in review_fields:
            review_fields.append("amount")
        existing.review_fields = review_fields
        logger.info(
            "Amount conflict on transaction %s: existing=%s, new=%s",
            existing.id, existing.amount, new_amount,
        )


async def resolve_and_link(
    db: AsyncSession,
    decision: DedupDecision,
    new_transaction: Transaction | None,
    document_id: uuid.UUID,
    extraction_id: uuid.UUID | None = None,
) -> Transaction | None:
    """Execute a dedup decision and return the surviving transaction.

    Returns None if the transaction was skipped (no new record created).
    """
    existing = decision.existing_transaction
    if (
        decision.action == "replace"
        and existing
        and new_transaction
        and is_bank_linked(existing.external_source, existing.external_id)
    ):
        doubt = why_not_filled(existing, new_transaction)
        if doubt:
            decision = replace(decision, action="review", reason=f"{doubt} ({decision.reason})")

    if decision.action == "create":
        if new_transaction:
            await transaction_repo.create(db, new_transaction)
            await _link_document(db, new_transaction.id, document_id, extraction_id, "duplicate_source")
        return new_transaction

    if decision.action == "skip":
        # Don't create a new transaction; link the document to the existing one
        existing = decision.existing_transaction
        if existing:
            await _link_document(db, existing.id, document_id, extraction_id, "corroborating")
            logger.info(
                "Dedup skip: linked doc %s to existing txn %s — %s",
                document_id, existing.id, decision.reason,
            )
        return None

    if decision.action == "replace":
        existing = decision.existing_transaction
        if existing and new_transaction and is_bank_linked(existing.external_source, existing.external_id):
            old_tax_inputs = tax_total_inputs(existing)
            fill_empty_from_document(existing, new_transaction)
            await transaction_repo.update(db, existing)
            await tax_return_repo.flag_unfiled_if_totals_moved(db, existing, old_tax_inputs)
            await _link_document(db, existing.id, document_id, extraction_id, "corroborating")
            logger.info(
                "Dedup replace: kept bank txn %s and filled it from doc %s — %s",
                existing.id, document_id, decision.reason,
            )
            return existing
        if existing and new_transaction:
            # Copy user edits from old to new
            _copy_user_edits(existing, new_transaction)

            # Soft-delete existing
            await tax_return_repo.flag_unfiled_where_counted(db, [existing])
            existing.deleted_at = datetime.now(timezone.utc)

            # Create new transaction
            await transaction_repo.create(db, new_transaction)

            # Link both documents to new transaction
            await _link_document(db, new_transaction.id, document_id, extraction_id, "duplicate_source")
            if existing.extraction_id:
                existing_doc_id = await _get_document_id_from_extraction(db, existing.extraction_id)
                if existing_doc_id:
                    await _link_document(db, new_transaction.id, existing_doc_id, existing.extraction_id, "corroborating")

            logger.info(
                "Dedup replace: replaced txn %s with new txn %s — %s",
                existing.id, new_transaction.id, decision.reason,
            )
        return new_transaction

    if decision.action == "review":
        # Create new transaction with needs_review status
        if new_transaction:
            new_transaction.status = "needs_review"
            if not new_transaction.review_fields:
                new_transaction.review_fields = ["vendor"]
            # Set review_reason from dedup decision, preserving any existing reason
            if new_transaction.review_reason:
                new_transaction.review_reason = f"{new_transaction.review_reason} | {decision.reason}"
            else:
                new_transaction.review_reason = decision.reason
            await transaction_repo.create(db, new_transaction)
            await _link_document(db, new_transaction.id, document_id, extraction_id, "duplicate_source")
            logger.info(
                "Dedup review: created txn %s for review — %s",
                new_transaction.id, decision.reason,
            )
        return new_transaction

    return new_transaction


async def _link_document(
    db: AsyncSession,
    transaction_id: uuid.UUID,
    document_id: uuid.UUID,
    extraction_id: uuid.UUID | None,
    link_type: str,
) -> None:
    """Create a TransactionDocument link."""
    await transaction_repo.create_transaction_document_link(
        db, transaction_id, document_id, extraction_id, link_type,
    )


def _copy_user_edits(old: Transaction, new: Transaction) -> None:
    """Copy user edits from old transaction to new one.

    A ``replace`` decision soft-deletes ``old`` and keeps ``new``. Every field
    not carried across is lost silently — the analytics queries filter on
    ``deleted_at IS NULL``, so the value simply stops existing with no error and
    no log line. Any column added to Transaction that a user can set, or that a
    better source can supply, has to be carried here.

    Where a person filed ``old`` (``filed_by_person_at``), what they chose wins
    over the document's guess: its category, sub-category, Schedule E line,
    scope and spending category. Otherwise the old value only fills a gap the
    document left. ``tax_relevant`` follows the same precedence
    (``settle_tax_relevant``, votes taken before anything changes): a person's
    vote on ``old`` decides, otherwise the document's, falling back to
    ``old``'s where the document's has no say (its category was uncategorized,
    say). Either way for the category and scope ``new`` ends up with.
    """
    person_filed = old.filed_by_person_at is not None
    old_vote, new_vote = tax_vote(old), tax_vote(new)
    carry_personal_transfer(old, new)
    _carry_placement(old, new)
    carry_filed_by_person(new, old)
    # A row read from a document has no scope until it is saved (the column's
    # default). A personal scope carries over only when a person chose it: most
    # personal rows are personal just by their bank account's default, and the
    # document's property and tax line must not be wiped for that. Any other
    # scope carries over, or a business row would turn into rental. Before the
    # category, whose tax fields depend on the scope.
    if new.transaction_scope is None and (person_filed or old.transaction_scope != TRANSACTION_SCOPE_PERSONAL):
        new.transaction_scope = old.transaction_scope
    carry_category(old, new)
    if person_filed:
        settle_tax_relevant(new, old_vote, [new_vote])
    else:
        settle_tax_relevant(new, new_vote, [old_vote])
    if old.tags and not new.tags:
        new.tags = old.tags
    # Quantity and unit move together or not at all — chk_txn_usage_paired
    # rejects half a pair, so copying one without the other would turn a silent
    # data loss into a failed insert.
    if old.usage_quantity is not None and new.usage_quantity is None:
        new.usage_quantity = old.usage_quantity
        new.usage_unit = old.usage_unit
    if old.service_period_start and not new.service_period_start:
        new.service_period_start = old.service_period_start
        new.service_period_end = old.service_period_end
    if person_filed and old.spending_category_id and not new.spending_category_id:
        new.spending_category_id = old.spending_category_id
    enforce_row_invariants_in_batch(new)


def _carry_placement(old: Transaction, new: Transaction) -> None:
    """Keep the old row's property or split when it outranks what the document named.

    The order is ``placement_precedence``: a placement a person filed, then a
    split (a person's allocation or a payee rule's, which beats a property a
    document guessed), then a single property, then none. Only the placement
    moves here; the person's filing mark follows separately, whichever copy
    they filed (``carry_filed_by_person``).
    """
    if placement_rank(old) > placement_rank(new):
        new.property_splits = copied_shares(old)
        new.property_id = old.property_id


async def _get_document_id_from_extraction(
    db: AsyncSession, extraction_id: uuid.UUID,
) -> uuid.UUID | None:
    """Get the document_id from an extraction."""
    return await extraction_repo.get_document_id(db, extraction_id)
