"""What a row's ``tax_relevant`` and ``schedule_e_line`` are, given its category.

Pure rules shared by every writer that files a row (the editor, payee rules,
the bank-row classifier, a document read) and frozen into the data migration
``taxfollowcat261201``, so the application, the repair and the extraction
prompt's property context (``claude_service.PROPERTY_CONTEXT_ADDENDUMS``) agree.
"""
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
    personal spending is tracked, not taxed. On a home the owner lives in
    (``PERSONAL_HOME_CLASSIFICATIONS``) an expense counts only when Schedule A
    has a line for it: mortgage interest and property taxes. ``None`` scope is
    a row not saved yet, which has the column's default, rental; ``None``
    classification is a row with no single property.
    """
    if category in NOT_TAX_RELEVANT_CATEGORIES or transaction_scope == TRANSACTION_SCOPE_PERSONAL:
        return False
    if property_classification in PERSONAL_HOME_CLASSIFICATIONS and category in EXPENSE_TAGS:
        return CATEGORY_TO_SCHEDULE_A.get(category) is not None
    return True


def schedule_e_line_for_category(category: str, transaction_scope: str | None) -> str | None:
    """The category's own Schedule E line for a rental row; a business or personal row has none."""
    if transaction_scope not in (None, TRANSACTION_SCOPE_RENTAL):
        return None
    return CATEGORY_TO_SCHEDULE_E.get(category)


def schedule_e_line_after_category_change(
    current_line: str | None, old_category: str, new_category: str, transaction_scope: str | None,
) -> str | None:
    """Move the line with the category, unless someone chose a different line."""
    if current_line != CATEGORY_TO_SCHEDULE_E.get(old_category):
        return current_line
    return schedule_e_line_for_category(new_category, transaction_scope)
