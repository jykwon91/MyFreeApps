"""Mark a row a person filed, so no payee rule ever refiles it."""
from datetime import datetime, timezone

from app.models.transactions.transaction import Transaction


def mark_filed_by_person(txn: Transaction) -> None:
    txn.filed_by_person_at = datetime.now(timezone.utc)


def carry_filed_by_person(into: Transaction, other: Transaction) -> None:
    """Make ``into`` the person's when either copy was, keeping the later mark.

    Two copies of one transaction become one row (a merge's survivor, a
    replace's new row). The mark protects what the person chose on either copy,
    its category and scope as well as its property, so it follows whichever
    copy they filed.
    """
    marks = [mark for mark in (into.filed_by_person_at, other.filed_by_person_at) if mark is not None]
    if marks:
        # Naive, so a value read back without its zone still compares.
        into.filed_by_person_at = max(marks, key=lambda mark: mark.replace(tzinfo=None))
