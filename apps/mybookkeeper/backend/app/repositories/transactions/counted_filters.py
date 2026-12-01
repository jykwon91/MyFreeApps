"""The rows that count towards any money figure.

Live (not soft-deleted), approved — which also leaves out rows marked as
duplicates, and the ones still waiting to be reviewed — and not a transfer:
moving money between your own accounts is neither earned nor spent.

``rental_finance_filters`` adds the one rule every rental figure, tax check and
rental dashboard shares: personal-scope rows are left out (``not_personal``).
Business rows stay. Cash flow chooses a scope itself on top of
``counted_transaction_filters``; monthly expenses deliberately keep transfers,
so they build their own filters.
"""
import uuid

from sqlalchemy import ColumnElement

from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL
from app.core.tags import TRANSACTION_TYPE_TRANSFER
from app.core.transaction_statuses import COUNTED_STATUS
from app.models.transactions.transaction import Transaction


def counted_transaction_filters(organization_id: uuid.UUID) -> list[ColumnElement[bool]]:
    return [
        Transaction.organization_id == organization_id,
        Transaction.deleted_at.is_(None),
        Transaction.status == COUNTED_STATUS,
        Transaction.transaction_type != TRANSACTION_TYPE_TRANSFER,
    ]


def not_personal() -> ColumnElement[bool]:
    """Personal spending is never on a tax form, so it stays out of every rental figure."""
    return Transaction.transaction_scope != TRANSACTION_SCOPE_PERSONAL


def rental_finance_filters(organization_id: uuid.UUID) -> list[ColumnElement[bool]]:
    """Counted rows that belong to the rental (or business) finances, never personal spending.

    Personal spending is never on a tax form, so it stays out of every rental
    figure and tax check even when it carries a leftover property.
    """
    return [
        *counted_transaction_filters(organization_id),
        not_personal(),
    ]
