"""Which of two rows' property placements wins, when two sources disagree.

A row's placement is its ``property_id`` or, when it is split, its shares (a
split row has no property of its own). When a duplicate merge or a dedup
replace has two placements to choose from, the order is:

1. a placement a person filed (``filed_by_person_at``), single or split; the
   most recently filed wins when both are
2. a split, which is a deliberate allocation, whether made by a person or by a
   payee rule they set up
3. a single property
4. none

So a rule's split beats a property a document guessed, but never a property a
person filed by hand. Equal ranks keep the first row (a merge's "a", a replace's
new row).
"""
from datetime import datetime
from decimal import Decimal

from app.models.transactions.transaction import Transaction

_NEVER = datetime.min


def is_placed(txn: Transaction) -> bool:
    """True when the row is filed under any house or split, by whoever filed it (rule, document or person)."""
    return txn.property_id is not None or bool(txn.property_splits)


def same_placement(txn_a: Transaction, txn_b: Transaction) -> bool:
    """True when both rows are filed alike: the same property, or the same properties with the same amounts."""

    def _shares(txn: Transaction) -> list[tuple[str, Decimal]]:
        return sorted((str(share.property_id), share.amount) for share in txn.property_splits)

    return txn_a.property_id == txn_b.property_id and _shares(txn_a) == _shares(txn_b)


def placement_rank(txn: Transaction) -> tuple[int, datetime]:
    """Higher wins. The datetime breaks a tie between two person-filed placements."""
    if not is_placed(txn):
        return 0, _NEVER
    if txn.filed_by_person_at is not None:
        # Naive, so a value read back without its zone still compares.
        return 3, txn.filed_by_person_at.replace(tzinfo=None)
    return (2 if txn.property_splits else 1), _NEVER
