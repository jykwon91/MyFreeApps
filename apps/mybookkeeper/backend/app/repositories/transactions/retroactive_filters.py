"""Which rows a classification rule may rewrite after the fact."""
import uuid

from sqlalchemy import ColumnElement

from app.models.transactions.transaction import Transaction
from app.repositories.transactions.counted_filters import not_personal


def retroactive_eligibility_filters(organization_id: uuid.UUID) -> list[ColumnElement[bool]]:
    """Live rows that are not personal and that no person filed.

    Rules carry tax categories and properties, and personal spending is never
    filed under either; a rule never undoes someone's own choice. The read and
    the lock before a write both use this, so a row that stops qualifying in
    between is not written to.
    """
    return [
        Transaction.organization_id == organization_id,
        Transaction.deleted_at.is_(None),
        Transaction.filed_by_person_at.is_(None),
        not_personal(),
    ]
