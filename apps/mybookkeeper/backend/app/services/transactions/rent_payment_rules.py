"""What filing a payment as rent makes of the row.

A payment linked to a tenant, or an Airbnb payout attributed to a property, is
rent: rental revenue on Schedule E's rents line. It needs no tenant to be
filed so. A row that was something else until now — a bank row Plaid filed as
``uncategorized``, not tax-relevant, often on a personal account — must take
the whole of that, not only the category, or the rent never reaches the tax
return. A row already filed as rental revenue on rental keeps how it was
filed. One on business or personal moves to rental: rent is reported on
Schedule E, never as business income or personal spending, and a personal row
can't carry the property rent is filed under.
"""
from __future__ import annotations

from app.core.spending_category_enums import TRANSACTION_SCOPE_RENTAL
from app.core.tags import RENTAL_REVENUE_CATEGORY as RENT_CATEGORY
from app.models.transactions.transaction import Transaction
from app.services.transactions.category_tax_fields import refile_tax_fields, tax_vote


def file_as_rent(txn: Transaction) -> None:
    if txn.category == RENT_CATEGORY and txn.transaction_scope == TRANSACTION_SCOPE_RENTAL:
        return
    old_category = txn.category
    old_tax_vote = tax_vote(txn)
    txn.category = RENT_CATEGORY
    txn.tags = [RENT_CATEGORY if tag == old_category else tag for tag in (txn.tags or [])]
    # A business or personal row has no Schedule E line, so it takes rent's own.
    rescoped = txn.transaction_scope != TRANSACTION_SCOPE_RENTAL
    txn.transaction_scope = TRANSACTION_SCOPE_RENTAL
    txn.spending_category_id = None
    refile_tax_fields(txn, old_category=old_category, rescoped=rescoped, prior_vote=old_tax_vote)
