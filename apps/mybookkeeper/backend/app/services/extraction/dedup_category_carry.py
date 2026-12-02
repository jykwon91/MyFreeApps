"""Which category a dedup ``replace`` keeps: the old row's, or the document's.

The category brings its transaction type, Schedule E line and sub-category with
it, so they move together. ``old`` is soft-deleted and ``new`` is kept.
"""
from app.core.tags import (
    TRANSACTION_TYPE_TRANSFER,
    TRANSFER_CATEGORY,
    UNCATEGORIZED_CATEGORY,
    schedule_e_line_after_category_change,
    transaction_type_for_category,
)
from app.models.transactions.transaction import Transaction


def person_chose_category(old: Transaction, new: Transaction) -> bool:
    """True when a person filed ``old`` and neither row is a transfer.

    Whether a payment is a transfer is the document's and the account's call, not
    a category a person picked, so a transfer on either side keeps the
    gap-filling rules. The transfer category itself is never copied: a row is a
    transfer only with the transfer type and its accounts, which a category copy
    cannot give.
    """
    return old.filed_by_person_at is not None and TRANSACTION_TYPE_TRANSFER not in (
        old.transaction_type, new.transaction_type,
    )


def carry_category(old: Transaction, new: Transaction) -> None:
    """Take ``old``'s category, sub-category and Schedule E line where they beat the document's.

    A category a person chose (see ``person_chose_category``) replaces the
    document's guess, and the guess's sub-category goes with it. Otherwise
    ``old`` only fills what the document left empty: an uncategorized row, or a
    missing sub-category or line.
    """
    person_chose = person_chose_category(old, new)
    moves = (
        old.category not in (UNCATEGORIZED_CATEGORY, TRANSFER_CATEGORY, new.category)
        and (person_chose or new.category == UNCATEGORIZED_CATEGORY)
    )
    if moves:
        document_category = new.category
        new.category = old.category
        new.transaction_type = transaction_type_for_category(old.category)
        if person_chose:
            new.schedule_e_line = schedule_e_line_after_category_change(
                new.schedule_e_line, document_category, old.category,
            )
            new.sub_category = None
    if old.sub_category and (person_chose or not new.sub_category):
        new.sub_category = old.sub_category
    if old.schedule_e_line and old.category == new.category and (person_chose or not new.schedule_e_line):
        new.schedule_e_line = old.schedule_e_line
