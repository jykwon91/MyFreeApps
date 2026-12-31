import uuid
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from app.models.extraction.extraction_types import ExtractionData
from app.models.extraction.filing_suggestion import FilingSuggestion


@dataclass(frozen=True)
class ProofCandidate:
    """A dated, nonzero item from an email, waiting to have its proof written.

    A booked item has its ``document_id`` and ``filing``. A duplicate has
    neither (nothing was saved or filed for it) and names the row it
    duplicates, if any.
    """

    data: ExtractionData
    doc_date: date
    amount: Decimal
    tags: list[str]
    property_id: uuid.UUID | None
    document_id: uuid.UUID | None = None
    extraction_id: uuid.UUID | None = None
    filing: FilingSuggestion | None = None
    duplicate_of_transaction_id: uuid.UUID | None = None
