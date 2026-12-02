"""What filing a payment as rent makes of the row.

A payment linked to a tenant, or an Airbnb payout attributed to a property, is
rent: rental revenue on Schedule E's rents line. It needs no tenant to be
filed so. A row that was something else until now — a bank row Plaid filed as
``uncategorized``, not tax-relevant, often on a personal account — must take
the whole of that, not only the category, or the rent never reaches the tax
return. A row already filed as rental revenue keeps how it was filed, unless
it is personal: rent is never personal spending, and a personal row can't
carry the property rent is filed under.
"""
from __future__ import annotations

from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL, TRANSACTION_SCOPE_RENTAL
from app.core.tags import CATEGORY_TO_SCHEDULE_E, schedule_e_line_after_category_change
from app.core.tags import RENTAL_REVENUE_CATEGORY as RENT_CATEGORY
from app.models.transactions.transaction import Transaction


def file_as_rent(txn: Transaction) -> None:
    was_personal = txn.transaction_scope == TRANSACTION_SCOPE_PERSONAL
    if txn.category == RENT_CATEGORY and not was_personal:
        return
    old_category = txn.category
    # A personal row's line was forced off, which is not a line someone chose.
    txn.schedule_e_line = (
        CATEGORY_TO_SCHEDULE_E.get(RENT_CATEGORY) if was_personal
        else schedule_e_line_after_category_change(txn.schedule_e_line, old_category, RENT_CATEGORY)
    )
    txn.category = RENT_CATEGORY
    txn.tags = [RENT_CATEGORY if tag == old_category else tag for tag in (txn.tags or [])]
    txn.tax_relevant = True
    txn.transaction_scope = TRANSACTION_SCOPE_RENTAL
    txn.spending_category_id = None
