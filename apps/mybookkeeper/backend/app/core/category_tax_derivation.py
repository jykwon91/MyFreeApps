"""What a row's ``tax_relevant`` and ``schedule_e_line`` are, given its category.

Pure rules shared by every writer that files a row (the editor, payee rules,
the bank-row classifier, a document read) and frozen into the data migration
``taxfollowcat261201``, so the application, the repair and the extraction
prompt's property context (``claude_service.PROPERTY_CONTEXT_ADDENDUMS``) agree.
"""
from collections.abc import Iterable

from app.core.property_classification_constants import PERSONAL_HOME_CLASSIFICATIONS
from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL, TRANSACTION_SCOPE_RENTAL
from app.core.tags import (
    CATEGORY_TO_SCHEDULE_A,
    CATEGORY_TO_SCHEDULE_E,
    EXPENSE_TAGS,
    NOT_TAX_RELEVANT_CATEGORIES,
)
from app.models.properties.property_classification import PropertyClassification


def tax_relevant_for_category(
    category: str,
    transaction_scope: str | None,
    property_classification: PropertyClassification | None,
) -> bool:
    """Whether a row filed under this category, scope and property reaches a tax form.

    Uncategorized rows, transfers, loan principal and deposits never do, and
    personal spending is tracked, not taxed. A rental expense on a home the
    owner lives in (``PERSONAL_HOME_CLASSIFICATIONS``) counts only when
    Schedule A has a line for it: mortgage interest and property taxes. A
    business expense there (a home office, supplies) still counts, on
    Schedule C. ``None`` scope is a row not saved yet, which has the column's
    default, rental; ``None`` classification is a row with no single property.
    """
    if category in NOT_TAX_RELEVANT_CATEGORIES or transaction_scope == TRANSACTION_SCOPE_PERSONAL:
        return False
    if (
        _is_rental(transaction_scope)
        and property_classification in PERSONAL_HOME_CLASSIFICATIONS
        and category in EXPENSE_TAGS
    ):
        return CATEGORY_TO_SCHEDULE_A.get(category) is not None
    return True


def schedule_e_line_for_category(category: str, transaction_scope: str | None) -> str | None:
    """The category's own Schedule E line for a rental row; a business or personal row has none."""
    if not _is_rental(transaction_scope):
        return None
    return CATEGORY_TO_SCHEDULE_E.get(category)


def tax_relevant_vote(
    tax_relevant: bool,
    category: str,
    transaction_scope: str | None,
    property_classification: PropertyClassification | None,
) -> bool | None:
    """What a row's own ``tax_relevant`` says when its fields go to another row.

    True: count it. False: someone chose to leave it out (a person, a reading)
    where its category, scope and property would count it. None: a False those
    forced (uncategorized, personal, an expense on the owner's home), which
    nobody chose and which says nothing about where the fields land.
    """
    if tax_relevant:
        return True
    return False if tax_relevant_for_category(category, transaction_scope, property_classification) else None


def settled_tax_relevant(
    votes: Iterable[bool | None],
    category: str,
    transaction_scope: str | None,
    property_classification: PropertyClassification | None,
) -> bool:
    """``tax_relevant`` for a row that ends up with other rows' fields (a merge, a dedup).

    ``votes`` are the ``tax_relevant_vote`` of each row whose value applies,
    taken with that row's own fields. The row counts where its final category,
    scope and property allow it, unless a vote chose to leave it out and none
    chose to count it (a True is never lost to a False, as a merge always
    worked). A True can't count what the final row's rules leave out.
    """
    cast = list(votes)
    chosen_out = False in cast and True not in cast
    return tax_relevant_for_category(category, transaction_scope, property_classification) and not chosen_out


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
