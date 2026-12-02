"""What a transaction's scope forces onto it.

Personal spending is tracked, never taxed, and it is not rental finance: a
personal row can never reach a tax form or a depreciation schedule, and it is
never filed under a property. So when a row becomes personal, the tax fields
and property it carried are forced off rather than rejected — a rental expense
re-scoped to personal in the editor still carries its Schedule E line and its
property, and making the user clear them first would only be friction. A
property someone names for a personal row in the same breath is refused
instead (``assert_no_property_named``): dropping it would lose their choice
without a word. A spending category only means something on a personal row,
so it is dropped from rental and business rows. ``chk_txn_personal_not_tax``,
``chk_txn_personal_no_property`` and ``chk_txn_spending_category_personal``
hold the same rules in the database.

``scope_overrides`` is pure: it takes the row's would-be values and returns
the overrides; ``apply_scope_rules`` sets them on a row. A split's shares are
not columns on the row; ``property_split_service.keep_split_consistent``
clears them.
"""
from __future__ import annotations

import uuid

from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL
from app.core.transaction_scope_messages import PERSONAL_HAS_NO_PROPERTY
from app.models.transactions.transaction import Transaction
from app.services.transactions.personal_property_error import PersonalPropertyError

ScopeOverrides = dict[str, bool | str | uuid.UUID | None]


def scope_overrides(
    *,
    transaction_scope: str,
    spending_category_id: uuid.UUID | None,
) -> ScopeOverrides:
    if transaction_scope != TRANSACTION_SCOPE_PERSONAL:
        return {"spending_category_id": None} if spending_category_id is not None else {}
    return {
        "property_id": None,
        "tax_relevant": False,
        "schedule_e_line": None,
        "is_capital_improvement": False,
        "placed_in_service_date": None,
    }


def assert_no_property_named(*, transaction_scope: str, property_id: uuid.UUID | None) -> None:
    """Refuse a property named for a row that is, or is becoming, personal.

    Raises ``PersonalPropertyError``.
    """
    if transaction_scope == TRANSACTION_SCOPE_PERSONAL and property_id is not None:
        raise PersonalPropertyError(PERSONAL_HAS_NO_PROPERTY)


def apply_scope_rules(txn: Transaction) -> None:
    for field, value in scope_overrides(
        transaction_scope=txn.transaction_scope,
        spending_category_id=txn.spending_category_id,
    ).items():
        setattr(txn, field, value)
