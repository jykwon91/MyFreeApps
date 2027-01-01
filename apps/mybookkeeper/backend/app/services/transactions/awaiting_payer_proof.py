"""Whether a row is only waiting for proof of who paid it. Pure."""
from app.core.transaction_statuses import (
    NEEDS_REVIEW_STATUS,
    SAME_PAYER_REVIEW_REASON_PREFIX,
    UNVERIFIED_STATUS,
)
from app.models.transactions.transaction import Transaction


def is_awaiting_payer_proof(txn: Transaction) -> bool:
    """Unverified, or flagged only as a possible repeat of the same payer's
    payment (weekly rent), which a bank row of its own answers. Any other
    review question stays the host's."""
    if txn.status == UNVERIFIED_STATUS:
        return True
    return (
        txn.status == NEEDS_REVIEW_STATUS
        and (txn.review_reason or "").startswith(SAME_PAYER_REVIEW_REASON_PREFIX)
        and "amount" not in (txn.review_fields or [])
    )
