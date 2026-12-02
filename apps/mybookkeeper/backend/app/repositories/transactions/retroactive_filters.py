"""Which rows a classification rule may rewrite after the fact."""
import uuid

from sqlalchemy import ColumnElement

from app.models.transactions.transaction import Transaction
from app.repositories.transactions.counted_filters import not_personal


def retroactive_row_filters() -> list[ColumnElement[bool]]:
    """Not personal and not filed by a person: what a rule may rewrite.

    Rules carry tax categories and properties, and personal spending is never
    filed under either; a rule never undoes someone's own choice.
    """
    return [Transaction.filed_by_person_at.is_(None), not_personal()]


def retroactive_eligibility_filters(organization_id: uuid.UUID) -> list[ColumnElement[bool]]:
    """The org's live rows a rule may rewrite, for the read that finds its targets."""
    return [
        Transaction.organization_id == organization_id,
        Transaction.deleted_at.is_(None),
        *retroactive_row_filters(),
    ]
