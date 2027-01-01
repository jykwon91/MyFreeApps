"""A better document for a bank row fills what the row lacks; it never replaces it.

The amount, date, direction, vendor and everything already set stay the bank's
(or the person's). Only empty fields take the document's values. A document
whose money went another way, or that still has to be checked, fills nothing:
its own row goes to review instead (``why_not_filled``).
"""
from app.core.duplicate_merge_constants import CARRY_OVER_FIELD_GROUPS
from app.core.field_is_set import field_is_set
from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL
from app.core.tags import UNCATEGORIZED_CATEGORY, transaction_type_for_category
from app.core.transaction_statuses import COUNTED_STATUS
from app.models.transactions.transaction import Transaction
from app.services.extraction.dedup_category_carry import carry_category
from app.services.transactions.bank_confirmation import count_expense_by_bank
from app.services.transactions.category_tax_fields import settle_tax_relevant, tax_vote
from app.services.transactions.row_invariants import enforce_row_invariants_in_batch

# The sub-category follows the category (``carry_category``).
_FILL_GROUPS: tuple[tuple[str, ...], ...] = (
    ("vendor",),
    ("description",),
    ("payment_method",),
    ("channel",),
    *(group for group in CARRY_OVER_FIELD_GROUPS if group != ("sub_category",)),
)


def why_not_filled(bank_row: Transaction, document_row: Transaction) -> str | None:
    """Why this document may not fill this bank row, or ``None`` when it may."""
    if document_row.transaction_type != bank_row.transaction_type:
        return "Same amount as a bank transaction that is not the same kind of payment"
    if document_row.status != COUNTED_STATUS:
        return "May belong to a bank transaction, which is left as it is until this is checked"
    return None


def fill_empty_from_document(bank_row: Transaction, document_row: Transaction) -> None:
    # Linked to the bank while still unverified: the document would have counted in its place.
    count_expense_by_bank(bank_row)
    for group in _FILL_GROUPS:
        if not field_is_set(getattr(bank_row, group[0])) and field_is_set(getattr(document_row, group[0])):
            for field in group:
                setattr(bank_row, field, getattr(document_row, field))
    if bank_row.tags in (None, [], [UNCATEGORIZED_CATEGORY]) and document_row.tags:
        bank_row.tags = document_row.tags
    if bank_row.filed_by_person_at is not None:
        return
    if (
        bank_row.property_id is None
        and not bank_row.property_splits
        and bank_row.transaction_scope != TRANSACTION_SCOPE_PERSONAL
    ):
        bank_row.property_id = document_row.property_id
    # Money in or out is the bank's fact, so a category of the other direction is not taken.
    if transaction_type_for_category(document_row.category) == bank_row.transaction_type:
        had_category = bank_row.category
        carry_category(document_row, bank_row)
        if bank_row.category != had_category:
            settle_tax_relevant(bank_row, tax_vote(document_row))
    enforce_row_invariants_in_batch(bank_row)
