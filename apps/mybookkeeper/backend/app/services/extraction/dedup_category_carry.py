"""Which category a dedup ``replace`` keeps: the old row's, or the document's.

The category brings its transaction type, tax relevance, Schedule E line and
sub-category with it, so they move together. ``old`` is soft-deleted and
``new`` is kept.
"""
from app.core.category_tax_derivation import schedule_e_line_for_category
from app.core.tags import (
    TRANSACTION_TYPE_TRANSFER,
    TRANSFER_CATEGORY,
    UNCATEGORIZED_CATEGORY,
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
    document's guess, and the sub-category and Schedule E line the guess implied
    go with it: they are the person's (their line, or the new category's default
    when they set none), never the document's, which no one chose. Otherwise
    ``old`` only fills what the document left empty: an uncategorized row, or a
    missing sub-category or line. A document is read with its line derived from
    its category, so an uncategorized one has none, and a line or sub-category it
    does carry is kept. Neither crosses categories.

    A category taken from ``old`` brings ``old``'s ``tax_relevant`` with it: the
    document's value was read for a different category. A category that stays
    the document's keeps the document's.
    """
    person_chose = person_chose_category(old, new)
    if old.category not in (UNCATEGORIZED_CATEGORY, TRANSFER_CATEGORY, new.category) and (
        person_chose or new.category == UNCATEGORIZED_CATEGORY
    ):
        new.category = old.category
        new.transaction_type = transaction_type_for_category(old.category)
        new.tax_relevant = old.tax_relevant
        if person_chose:
            new.schedule_e_line = old.schedule_e_line or schedule_e_line_for_category(
                old.category, new.transaction_scope,
            )
            new.sub_category = None
    if old.category != new.category:
        return
    if old.sub_category and (person_chose or not new.sub_category):
        new.sub_category = old.sub_category
    if old.schedule_e_line and (person_chose or not new.schedule_e_line):
        new.schedule_e_line = old.schedule_e_line
