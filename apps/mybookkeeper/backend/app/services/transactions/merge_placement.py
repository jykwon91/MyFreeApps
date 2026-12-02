"""Which property a duplicate merge's survivor ends up filed under.

A row's placement is its ``property_id`` or, when it is split, its shares: a
split row has no property of its own. The merge picks one row's placement for
the survivor, so the survivor takes that row's whole placement, never a
property laid over its own shares and never a split lost with the removed row.
A split is a deliberate allocation, so on its own it outranks a single property
on the other copy.
"""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tax_total_inputs import tax_total_inputs
from app.models.transactions.transaction import Transaction
from app.repositories.tax import tax_return_repo
from app.repositories.transactions import property_split_repo


def _is_placed(txn: Transaction) -> bool:
    return txn.property_id is not None or bool(txn.property_splits)


def preferred_placement(txn_a: Transaction, txn_b: Transaction) -> str:
    """``"a"`` or ``"b"``: the row whose placement the survivor takes when nobody picks."""
    if not _is_placed(txn_a) and _is_placed(txn_b):
        return "b"
    if _is_placed(txn_a) and _is_placed(txn_b) and not txn_a.property_splits and txn_b.property_splits:
        return "b"
    return "a"


def named_property(txn: Transaction) -> uuid.UUID | None:
    """A property the row is filed under: its own, or the first of its shares."""
    if txn.property_id is not None:
        return txn.property_id
    return txn.property_splits[0].property_id if txn.property_splits else None


async def take_placement(db: AsyncSession, survivor: Transaction, picked: Transaction) -> None:
    """Make the survivor's shares those of ``picked``, which has set the survivor's ``property_id`` already.

    The survivor keeps its own shares when it is the picked row. Otherwise a
    picked split replaces them, and a picked property (or none) ends them.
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
