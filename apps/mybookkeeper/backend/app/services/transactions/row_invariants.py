"""The one place a row's derived fields are brought back in line after a writer changes it.

A transfer forces its tax fields off, personal scope forces its tax fields and
property off, and a split follows its row's property, type, scope and amount.
Writers change a row's category, scope, property, amount or identity and then
call ``enforce_row_invariants`` instead of picking some of these steps, so none
can be forgotten. The order matters: a transfer's fields first, then the scope
rules, then the split (which reads the property the scope rules may have cleared).

Background writers (a bank sync, a document re-read) must never fail a whole
batch over one row, so they call ``enforce_row_invariants_in_batch``: a split
that can't follow a much smaller amount is dropped and the row goes to review.
"""
import logging

from app.core.property_split_constants import SPLIT_DROPPED_FOR_REVIEW
from app.models.transactions.transaction import Transaction
from app.repositories.transactions import property_split_repo
from app.services.transactions.personal_transfer_status import set_status
from app.services.transactions.property_split_error import PropertySplitError
from app.services.transactions.property_split_service import keep_split_consistent
from app.services.transactions.scope_rules import apply_scope_rules
from app.services.transactions.transfer_rules import transfer_overrides

logger = logging.getLogger(__name__)

_REVIEW_FIELD = "property"


def enforce_row_fields(txn: Transaction) -> None:
    """Transfer overrides, then scope rules: the row's own fields, with its shares left as they are.

    A merge needs this alone first, so the row satisfies its CHECK constraints
    before another row's shares are moved onto it, and its old shares (which
    that move is about to replace) are not rescaled, which could refuse them.
    Raises ``TransferRuleError``.
    """
    for field, value in transfer_overrides(
        transaction_type=txn.transaction_type,
        category=txn.category,
        account_id=txn.account_id,
        transfer_to_account_id=txn.transfer_to_account_id,
    ).items():
        setattr(txn, field, value)
    apply_scope_rules(txn)


def enforce_row_invariants(txn: Transaction) -> None:
    """The row's fields, then its split. Raises ``TransferRuleError`` or ``PropertySplitError``."""
    enforce_row_fields(txn)
    keep_split_consistent(txn)


def enforce_row_invariants_in_batch(txn: Transaction) -> None:
    """``enforce_row_invariants`` for a writer that must not fail its batch.

    Only a split that can't be rescaled to the new amount is handled: its shares
    are dropped, the row is set to needs_review with ``property`` in its review
    fields, and a warning is logged. Anything else still raises.
    """
    try:
        enforce_row_invariants(txn)
    except PropertySplitError:
        property_split_repo.clear_shares(txn)
        set_status(txn, "needs_review")
        txn.review_fields = list(dict.fromkeys([*(txn.review_fields or []), _REVIEW_FIELD]))
        txn.review_reason = f"{txn.review_reason} | {SPLIT_DROPPED_FOR_REVIEW}" if txn.review_reason else SPLIT_DROPPED_FOR_REVIEW
        logger.warning("Transaction %s no longer fits its property split at its new amount; sent for review", txn.id)
