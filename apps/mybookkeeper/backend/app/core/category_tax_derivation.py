"""What a row's ``tax_relevant`` and ``schedule_e_line`` are, given its category.

Pure rules shared by every writer that files a row (the editor, payee rules,
the bank-row classifier, a document read) and frozen into the data migration
``taxfollowcat261201``, so the application and the repair agree.
"""
from collections.abc import Iterable

from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL, TRANSACTION_SCOPE_RENTAL
from app.core.tags import CATEGORY_TO_SCHEDULE_E, NOT_TAX_RELEVANT_CATEGORIES


def tax_relevant_for_category(category: str, transaction_scope: str | None) -> bool:
    """Whether a row filed under this category and scope reaches a tax form.

    Uncategorized rows, transfers, loan principal and deposits never do, and
    personal spending is tracked, not taxed. Everything else does, whatever
    property it is filed under: a home the owner partly rents out has rental
    expenses like any rental. ``None`` scope is a row not saved yet, which has
    the column's default, rental.
    """
    return category not in NOT_TAX_RELEVANT_CATEGORIES and transaction_scope != TRANSACTION_SCOPE_PERSONAL


def schedule_e_line_for_category(category: str, transaction_scope: str | None) -> str | None:
    """The category's own Schedule E line for a rental row; a business or personal row has none."""
    if not _is_rental(transaction_scope):
        return None
    return CATEGORY_TO_SCHEDULE_E.get(category)


def tax_relevant_vote(tax_relevant: bool, category: str, transaction_scope: str | None) -> bool | None:
    """What a row's own ``tax_relevant`` says when its fields go to another row.

    True: count it. False: someone chose to leave it out (a person, a reading)
    where its category and scope would count it. None: a False those forced
    (uncategorized, a non-tax category, personal), which nobody chose and which
    says nothing about where the fields land.
    """
    if tax_relevant:
        return True
    return False if tax_relevant_for_category(category, transaction_scope) else None


def settled_tax_relevant(
    own_vote: bool | None, other_votes: Iterable[bool | None], category: str, transaction_scope: str | None,
) -> bool:
    """``tax_relevant`` for a row whose fields changed hands or scope (a merge, a dedup, a rescope).

    Votes are ``tax_relevant_vote``s, each taken with its row's fields before
    anything changed. ``own_vote`` is the one that decides when it has a say:
    the receiving row's own, or the row whose fields it took. Only when it has
    none (its False was forced, or it never had a value) do ``other_votes``
    count: a True among them counts the row, else a False leaves it out. With
    no vote at all the row is derived. Whatever decides, the row never counts
    what its final category and scope leave out.
    """
    if own_vote is None:
        others = set(other_votes)
        own_vote = True if True in others else (False if False in others else None)
    return tax_relevant_for_category(category, transaction_scope) and own_vote is not False


def carried_schedule_e_line(source_line: str | None, category: str, target_scope: str | None) -> str | None:
    """``schedule_e_line`` for a row that took another row's category.

    A rental target takes the source's line, or the category's own where the
    source has none: nobody can clear a line, so a missing one (a personal or
    business source's) was never chosen. Other scopes have no line.
    """
    if not _is_rental(target_scope):
        return None
    return source_line or CATEGORY_TO_SCHEDULE_E.get(category)


def schedule_e_line_after_category_change(
    current_line: str | None, old_category: str, new_category: str, transaction_scope: str | None,
) -> str | None:
    """Move the line with the category, unless someone chose a different line."""
    if current_line != CATEGORY_TO_SCHEDULE_E.get(old_category):
        return current_line
    return schedule_e_line_for_category(new_category, transaction_scope)


def _is_rental(transaction_scope: str | None) -> bool:
    return transaction_scope in (None, TRANSACTION_SCOPE_RENTAL)
