"""Suspected duplicate transactions: find them, keep one, dismiss, or merge two."""
import uuid
from datetime import datetime, timezone

from app.core.bank_linked import is_bank_linked
from app.core.context import RequestContext
from app.core.duplicate_merge_constants import BANK_RECORD_FIELDS
from app.core.tags import UNCATEGORIZED_CATEGORY, transaction_type_for_category
from app.core.tax_total_inputs import tax_total_inputs
from app.core.tax_year_after_date_change import tax_year_after_date_change
from app.core.transaction_statuses import COUNTED_STATUS
from app.db.session import AsyncSessionLocal, unit_of_work
from app.mappers.duplicate_pair_mapper import to_duplicate_pair
from app.models.transactions.transaction import Transaction
from app.repositories import transaction_repo
from app.repositories.tax import tax_return_repo
from app.schemas.transactions.duplicate import DuplicateMergeFieldSource, DuplicateMergeOverrides, DuplicatePair
from app.services.transactions.bank_confirmation import confirm_by_bank
from app.services.transactions.bank_record import apply_bank_record, bank_record_of
from app.services.transactions.category_tax_fields import carry_schedule_e_line, settle_tax_relevant, tax_vote
from app.services.transactions.duplicate_absorb import absorb_duplicates
from app.services.transactions.merge_placement import (
    assert_placement_fits_scope,
    carry_filing,
    placement_picked_by_hand,
    preferred_placement,
    take_placement,
)
from app.services.transactions.merge_strategy import MERGEABLE_FIELDS, auto_pick_defaults
from app.services.transactions.personal_transfer_status import set_status
from app.services.transactions.row_invariants import enforce_row_fields, enforce_row_invariants


async def get_duplicate_pairs(
    ctx: RequestContext,
    *,
    limit: int = 100,
) -> list[DuplicatePair]:
    """Suspected duplicate transaction pairs, each naming the side whose placement a merge keeps by default."""
    async with AsyncSessionLocal() as db:
        found = await transaction_repo.find_duplicate_pairs(db, ctx.organization_id, limit=limit)
        linked_documents = await transaction_repo.get_linked_document_ids(
            db, [txn.id for txn_a, txn_b, _ in found for txn in (txn_a, txn_b)],
        )
        return [
            to_duplicate_pair(txn_a, txn_b, date_diff, linked_documents, preferred_placement(txn_a, txn_b))
            for txn_a, txn_b, date_diff in found
        ]


async def keep_transaction(
    ctx: RequestContext,
    keep_id: uuid.UUID,
    delete_ids: list[uuid.UUID],
) -> dict[str, int]:
    """Keep one transaction and fold the others into it (see ``absorb_duplicates``)."""
    async with unit_of_work() as db:
        # One org-scoped, id-ordered lock over the kept row and the rows to delete.
        # Anything missing, in another org or already deleted is simply not in the set.
        locked = await transaction_repo.lock_live_transactions(
            db, [keep_id, *delete_ids], ctx.organization_id,
        )
        keep_txn = next((t for t in locked if t.id == keep_id), None)
        if keep_txn is None:
            raise ValueError("Transaction to keep not found")
        to_delete = [t for t in locked if t.id != keep_id]
        old_tax_inputs = tax_total_inputs(keep_txn)
        bank_record = bank_record_of(keep_txn, to_delete)
        # Read before they are removed, which takes their status.
        bank_rows = [t for t in to_delete if is_bank_linked(t.external_source, t.external_id)]
        bank_row_counted = any(t.status == COUNTED_STATUS for t in bank_rows)

        await absorb_duplicates(db, keep_txn, to_delete)
        if bank_record is not None:
            await apply_bank_record(db, keep_txn, bank_record)
            if keep_txn.account_id is None:
                keep_txn.account_id = next((t.account_id for t in to_delete if t.account_id), None)
            enforce_row_invariants(keep_txn)
        if bank_rows:
            # The kept row may still be waiting on an email's word; the bank's money counts.
            await confirm_by_bank(
                db, keep_txn, [text for t in bank_rows for text in (t.vendor, t.description)],
                bank_row_counted=bank_row_counted,
            )

        keep_txn.duplicate_reviewed_at = datetime.now(timezone.utc)
        await tax_return_repo.flag_unfiled_if_totals_moved(db, keep_txn, old_tax_inputs)

        return {"kept": 1, "deleted": len(to_delete)}


async def dismiss_duplicates(
    ctx: RequestContext,
    transaction_ids: list[uuid.UUID],
) -> dict[str, int]:
    """Mark transactions as reviewed (not duplicates)."""
    async with unit_of_work() as db:
        reviewed = await transaction_repo.mark_duplicate_reviewed(
            db, transaction_ids, ctx.organization_id,
        )
        return {"reviewed": reviewed}


async def merge_transactions(
    ctx: RequestContext,
    transaction_a_id: uuid.UUID,
    transaction_b_id: uuid.UUID,
    surviving_id: uuid.UUID,
    field_overrides: DuplicateMergeOverrides,
) -> Transaction:
    """Merge two duplicate transactions into one surviving record.

    Field values are chosen per MERGEABLE_FIELDS: use the override when provided,
    otherwise fall back to auto_pick_defaults heuristics. Tags are always unioned
    from both transactions regardless of overrides. transaction_type follows the
    merged category; tax_year follows the date only when it changed and wasn't
    chosen by hand. tax_relevant is settled from the copies' votes
    (``settle_tax_relevant``): a category taken from the other copy brings that
    copy's vote and its schedule_e_line (a line chosen by hand on the survivor
    stays); a kept category keeps the survivor's own vote; and a True counts
    only as far as the survivor's final category and scope allow. The property field moves
    the picked row's whole placement, a property or its split shares (see
    ``merge_placement``). The non-surviving transaction is folded into the
    survivor by ``absorb_duplicates``.
    """
    if transaction_a_id == transaction_b_id:
        raise ValueError("A transaction can't be merged with itself")
    if surviving_id not in (transaction_a_id, transaction_b_id):
        raise ValueError("surviving_id must be one of transaction_a_id or transaction_b_id")

    async with unit_of_work() as db:
        # Lock both live rows, as keep does: a row deleted in another tab, or by a merge
        # that got there first, must not survive or be merged into.
        locked = {
            t.id: t
            for t in await transaction_repo.lock_live_transactions(
                db, [transaction_a_id, transaction_b_id], ctx.organization_id,
            )
        }
        txn_a = locked.get(transaction_a_id)
        txn_b = locked.get(transaction_b_id)

        if txn_a is None:
            raise ValueError(f"Transaction {transaction_a_id} not found")
        if txn_b is None:
            raise ValueError(f"Transaction {transaction_b_id} not found")

        survivor = txn_a if surviving_id == transaction_a_id else txn_b
        loser = txn_b if surviving_id == transaction_a_id else txn_a
        old_survivor_tax_inputs = tax_total_inputs(survivor)
        old_date = survivor.transaction_date
        old_category = survivor.category
        bank_record = bank_record_of(survivor, [loser])

        overrides_dict = field_overrides.model_dump(exclude_none=True)
        auto_picks = auto_pick_defaults(txn_a, txn_b)

        # A property picked by hand for a personal survivor is refused, not
        # dropped, and before anything changes.
        picked_by_hand = False
        if field_overrides.property_id is not None:
            picked = txn_a if field_overrides.property_id == DuplicateMergeFieldSource.a else txn_b
            assert_placement_fits_scope(survivor, picked)
            # The dialog sends the side it previewed, so a pick is "by hand" only when it
            # names a row filed differently from the one the placements make the default
            # now: not when the rows changed since the dialog loaded and its pick has
            # become the default, and not when both are filed alike. Decided here, while
            # the rows still have the placements they came with.
            picked_by_hand = placement_picked_by_hand(txn_a, txn_b, field_overrides.property_id)

        # Each copy's tax vote is for its own fields, so read before anything changes.
        survivor_vote, loser_vote = tax_vote(survivor), tax_vote(loser)

        # First change, so a conflicting tenant, vendor or activity refuses before anything else.
        await absorb_duplicates(db, survivor, [loser])

        for field in MERGEABLE_FIELDS:
            # The bank's amount and date stand: ``apply_bank_record`` sets them once,
            # so a tax year chosen by hand isn't reset by a date that moves and moves back.
            if bank_record is not None and field in BANK_RECORD_FIELDS:
                continue
            if field == "tags":
                # Always union tags from both transactions
                merged_tags = list(dict.fromkeys(
                    (txn_a.tags or []) + (txn_b.tags or [])
                ))
                survivor.tags = merged_tags
                continue

            source = overrides_dict.get(field) or auto_picks[field]
            value = getattr(txn_a, field) if source == "a" else getattr(txn_b, field)
            setattr(survivor, field, value)

        survivor.tax_year = tax_year_after_date_change(
            survivor.tax_year, old_date, survivor.transaction_date,
        )
        survivor.transaction_type = transaction_type_for_category(survivor.category)
        # No category says which way the money went, but the bank does.
        if bank_record is not None and survivor.category == UNCATEGORIZED_CATEGORY:
            survivor.transaction_type = bank_record.transaction_type
        # Two copies of one payment ran through the same account, so whichever
        # copy knows the account keeps it — the same "prefer non-null" the
        # other merge fields follow.
        if survivor.account_id is None:
            survivor.account_id = loser.account_id
        if survivor.transfer_to_account_id is None:
            survivor.transfer_to_account_id = loser.transfer_to_account_id
        # The row is consistent (type, transfer, scope) before anything flushes,
        # so moving the picked row's shares over can't trip a CHECK. Its own
        # shares are left alone: the move below replaces them, and rescaling
        # ones that are about to go could refuse a merge that needs no split.
        enforce_row_fields(survivor)
        if bank_record is not None:
            await apply_bank_record(db, survivor, bank_record)
        # The property field moved the picked row's property over; its shares go with it.
        placement_source = overrides_dict.get("property_id") or auto_picks["property_id"]
        picked_row = txn_a if placement_source == "a" else txn_b
        await take_placement(db, survivor, picked_row)
        carry_filing(survivor, loser, picked_by_hand=picked_by_hand)
        # Absorbing settled tax_relevant for the survivor's category as it was;
        # the category picked since may be the other copy's, so it is settled
        # again for the final row, from the votes taken before either. A taken
        # category comes with that copy's choice and line; a kept one keeps
        # the survivor's own choice.
        if survivor.category != old_category:
            settle_tax_relevant(survivor, loser_vote)
            carry_schedule_e_line(survivor, loser, old_category=old_category)
        else:
            settle_tax_relevant(survivor, survivor_vote)
        # The shares just taken follow the survivor's amount, scope and type.
        enforce_row_invariants(survivor)

        # Mark the survivor as approved and reviewed (a personal transfer stays one)
        set_status(survivor, COUNTED_STATUS)
        survivor.duplicate_reviewed_at = datetime.now(timezone.utc)
        await tax_return_repo.flag_unfiled_if_totals_moved(db, survivor, old_survivor_tax_inputs)

        # Flush survivor changes before re-fetching
        await transaction_repo.flush(db)

        # Re-fetch with selectinload to avoid DetachedInstanceError after session closes
        fetched = await transaction_repo.get_by_id(db, survivor.id, ctx.organization_id)
        if not fetched:
            raise ValueError(f"Surviving transaction {survivor.id} not found after merge")
        return fetched
