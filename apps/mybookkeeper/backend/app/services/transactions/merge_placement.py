"""Which property a duplicate merge's survivor ends up filed under.

A row's placement is its ``property_id`` or, when it is split, its shares: a
split row has no property of its own. The merge picks one row's placement for
the survivor, so the survivor takes that row's whole placement, never a
property laid over its own shares and never a split lost with the removed row.
Who wins when nobody picks is ``placement_precedence``; the filing mark moves
only with a placement a person filed, or when the person picks in the dialog.
"""
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL
from app.core.tax_total_inputs import tax_total_inputs
from app.core.transaction_scope_messages import PERSONAL_HAS_NO_PROPERTY
from app.models.transactions.transaction import Transaction
from app.repositories.tax import tax_return_repo
from app.repositories.transactions import property_split_repo
from app.services.transactions.filed_by_person import mark_filed_by_person
from app.services.transactions.personal_property_error import PersonalPropertyError
from app.services.transactions.placement_precedence import is_placed, placement_rank
from app.services.transactions.scope_rules import assert_no_property_named


def preferred_placement(txn_a: Transaction, txn_b: Transaction) -> str:
    """``"a"`` or ``"b"``: the row whose placement the survivor takes when nobody picks."""
    return "b" if placement_rank(txn_b) > placement_rank(txn_a) else "a"


def assert_placement_fits_scope(survivor: Transaction, picked: Transaction) -> None:
    """Refuse a hand-picked property or split for a personal survivor, which has none to take.

    Raises ``PersonalPropertyError``.
    """
    assert_no_property_named(transaction_scope=survivor.transaction_scope, property_id=picked.property_id)
    if survivor.transaction_scope == TRANSACTION_SCOPE_PERSONAL and picked.property_splits:
        raise PersonalPropertyError(PERSONAL_HAS_NO_PROPERTY)


async def take_placement(db: AsyncSession, survivor: Transaction, picked: Transaction) -> None:
    """Make the survivor's shares those of ``picked``, which has set the survivor's ``property_id`` already.

    The survivor keeps its own shares when it is the picked row. Otherwise a
    picked split replaces them, and a picked property (or none) ends them. Call
    it once the survivor's other fields are consistent: it flushes.
    """
    if picked is survivor:
        return
    had_shares = bool(survivor.property_splits)
    if picked.property_splits:
        await property_split_repo.replace_shares(
            db, survivor, [(share.property_id, share.amount) for share in picked.property_splits],
        )
    else:
        property_split_repo.clear_shares(survivor)
    # Per-property Schedule E figures move with the shares though the row's own fields don't.
    if (had_shares or picked.property_splits) and tax_total_inputs(survivor) is not None:
        await tax_return_repo.flag_unfiled_for_recompute(db, survivor.organization_id)


def carry_filing(survivor: Transaction, picked: Transaction, *, picked_by_hand: bool) -> None:
    """The survivor is the person's when they picked in the dialog, or the picked placement was theirs."""
    if picked_by_hand:
        mark_filed_by_person(survivor)
    elif picked is not survivor and picked.filed_by_person_at is not None and is_placed(picked):
        survivor.filed_by_person_at = picked.filed_by_person_at
