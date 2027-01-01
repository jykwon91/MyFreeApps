"""Has anything happened to a transaction since a document booked it?"""
from datetime import timedelta

from app.core.document_constants import EXTRACTION_SAVE_MARGIN_SECONDS
from app.models.transactions.transaction import Transaction

# Booking saves a row more than once, all within the time a read has for saving.
_BOOKING_TIME = timedelta(seconds=EXTRACTION_SAVE_MARGIN_SECONDS)


def changed_since_booked(txn: Transaction) -> bool:
    """Whether deleting the row would lose more than the document says.

    An edited amount or date leaves no mark of its own, so any later change
    counts: a person's edit, approval or delete, or a bank payment matched to it.
    A payment tied to a tenant counts too, since its receipts hang off the row.
    """
    return (
        txn.is_manual
        or txn.reconciled
        or txn.deleted_at is not None
        or txn.external_id is not None
        or txn.applicant_id is not None
        or txn.filed_by_person_at is not None
        or txn.duplicate_reviewed_at is not None
        or txn.updated_at - txn.created_at > _BOOKING_TIME
    )
