"""How a row's tax fields follow the category it is filed under.

``tax_relevant`` and ``schedule_e_line`` are derived from the category (and the
scope), not independent facts. A bank row arrives ``uncategorized``: not
tax-relevant, no line. Whoever files it under a real category, a person in the
editor or a payee rule, must bring both fields along, or an approved expense
silently drops out of the Schedule E totals, which sum only tax-relevant rows
that have a line. Every writer that changes a category calls
``refile_tax_fields`` instead of choosing some of these steps.

Transfers and personal rows are forced off afterwards by
``row_invariants.enforce_row_invariants``; ``tax_relevant_for_category`` agrees
with that, so the two never fight.
"""
from collections.abc import Collection

from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL
from app.core.tags import (
    CATEGORY_TO_SCHEDULE_E,
    TRANSFER_CATEGORY,
    UNCATEGORIZED_CATEGORY,
    schedule_e_line_after_category_change,
)
from app.models.transactions.transaction import Transaction

# Fields a writer may have been told outright, in the same edit as the category.
TAX_RELEVANT_FIELD = "tax_relevant"
SCHEDULE_E_LINE_FIELD = "schedule_e_line"


def tax_relevant_for_category(category: str, transaction_scope: str | None) -> bool:
    """Whether a row filed under this category and scope reaches a tax form.

    A row still ``uncategorized`` has nothing to report, a transfer is never a
    tax event, and personal spending is tracked, not taxed. ``None`` is a row
    not saved yet, which has the column's default scope, rental.
    """
    return (
        category not in (UNCATEGORIZED_CATEGORY, TRANSFER_CATEGORY)
        and transaction_scope != TRANSACTION_SCOPE_PERSONAL
    )


def refile_tax_fields(
    txn: Transaction,
    *,
    old_category: str,
    was_personal: bool = False,
    chosen: Collection[str] = (),
) -> None:
    """Bring ``tax_relevant`` and ``schedule_e_line`` in line with the row's new category.

    Call it after the row's category and scope are set. The line moves with the
    category unless someone chose a different one
    (``schedule_e_line_after_category_change``); a row that was personal has a
    line that was forced off, which nobody chose, so it takes the category's
    own. ``chosen`` names the fields the same edit set explicitly
    (``TAX_RELEVANT_FIELD``, ``SCHEDULE_E_LINE_FIELD``): a person's value wins
    over the derived one.
    """
    if TAX_RELEVANT_FIELD not in chosen:
        txn.tax_relevant = tax_relevant_for_category(txn.category, txn.transaction_scope)
    if SCHEDULE_E_LINE_FIELD not in chosen:
        txn.schedule_e_line = (
            CATEGORY_TO_SCHEDULE_E.get(txn.category) if was_personal
            else schedule_e_line_after_category_change(txn.schedule_e_line, old_category, txn.category)
        )
