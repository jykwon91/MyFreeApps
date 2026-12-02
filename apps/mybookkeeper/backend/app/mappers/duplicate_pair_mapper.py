"""Two suspected-duplicate transactions as the pair the merge dialog compares."""
import uuid

from app.models.transactions.transaction import Transaction
from app.schemas.transactions.duplicate import DuplicateMergeFieldSource, DuplicatePair, DuplicateTransactionRead

_HIGH_CONFIDENCE_DAYS = 3
_MEDIUM_CONFIDENCE_DAYS = 10


def _confidence(date_diff_days: int) -> str:
    if date_diff_days <= _HIGH_CONFIDENCE_DAYS:
        return "high"
    return "medium" if date_diff_days <= _MEDIUM_CONFIDENCE_DAYS else "low"


def _side(txn: Transaction, linked_document_ids: list[uuid.UUID]) -> DuplicateTransactionRead:
    side = DuplicateTransactionRead.model_validate(txn)
    side.linked_document_ids = linked_document_ids
    return side


def to_duplicate_pair(
    txn_a: Transaction,
    txn_b: Transaction,
    date_diff_days: int,
    linked_documents: dict[uuid.UUID, list[uuid.UUID]],
    default_property_side: str,
) -> DuplicatePair:
    """``default_property_side`` is the side whose property or split a merge keeps when nobody picks."""
    property_match = (
        txn_a.property_id == txn_b.property_id
        or txn_a.property_id is None
        or txn_b.property_id is None
    )
    return DuplicatePair(
        id=f"{txn_a.id}_{txn_b.id}",
        transaction_a=_side(txn_a, linked_documents.get(txn_a.id, [])),
        transaction_b=_side(txn_b, linked_documents.get(txn_b.id, [])),
        date_diff_days=date_diff_days,
        property_match=property_match,
        confidence=_confidence(date_diff_days),
        default_property_side=DuplicateMergeFieldSource(default_property_side),
    )
