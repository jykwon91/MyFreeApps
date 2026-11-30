"""Rules for the document type Claude reports. Pure, shared by the upload and email paths.

Claude's output is untrusted: a type the database does not accept is converted
here, and a malformed amount or date means "no charge", never an exception.
"""
from dataclasses import replace

from app.core.document_constants import (
    HELD_CONFIRMATION_REVIEW_REASON,
    HELD_CONFIRMATION_SOURCE_TYPE,
    PAYMENT_CONFIRMATION_DOCUMENT_TYPE,
    VALID_STORED_DOCUMENT_TYPES,
)
from app.core.parsers import safe_date, safe_decimal
from app.mappers.extraction_mapper import MappedItem


def normalize_document_type(doc_type: str, data: dict | None) -> str:
    """Coerce a Claude document_type for storage.

    ``payment_confirmation`` is a routing label, not a storable type. With a
    recordable amount it becomes ``invoice``. Without one it is returned as is,
    so the caller's skip can still see it and must not store it on an
    extraction row. Any other unknown type becomes ``other``.
    """
    if doc_type == PAYMENT_CONFIRMATION_DOCUMENT_TYPE:
        if data is not None and has_recordable_expense(data):
            return "invoice"
        return doc_type
    if doc_type in VALID_STORED_DOCUMENT_TYPES:
        return doc_type
    return "other"


def extraction_record_type(reading_type: str | None, items: list[dict]) -> str:
    """The type for an upload's extraction row: always one the database accepts.

    Duplicate detection ranks a source by it, so it comes from the whole
    reading's label or else the first kept item that isn't a confirmation.
    """
    if reading_type and reading_type != PAYMENT_CONFIRMATION_DOCUMENT_TYPE:
        return normalize_document_type(reading_type, None)
    for data in items:
        if not is_payment_confirmation_item(data, reading_type):
            return normalize_document_type(data.get("document_type", "invoice"), data)
    return HELD_CONFIRMATION_SOURCE_TYPE


def is_payment_confirmation_item(data: dict, reading_type: str | None) -> bool:
    """An item is labelled by its own type, or else by the whole reading's."""
    return (data.get("document_type") or reading_type) == PAYMENT_CONFIRMATION_DOCUMENT_TYPE


def has_recordable_expense(data: dict) -> bool:
    """Return True if the extraction carries a real, recordable charge.

    A document with a valid transaction_date AND a nonzero amount is a real
    expense/income record that must never be silently dropped: a utility "bill
    ready" email that states an amount due is the ONLY record of that charge,
    even if Claude labels it a payment confirmation.
    """
    if not safe_date(data.get("date")):
        return False
    amount = safe_decimal(_amount_str(data.get("amount")))
    return amount is not None and abs(amount) > 0


def hold_confirmation_for_review(item: MappedItem) -> MappedItem:
    """Keep an uploaded confirmation's charge, uncounted until a person approves it.

    It may repeat a bill already recorded, or be a personal payment such as a
    tax bill, and only the user knows which.
    """
    reasons = [item.review_reason, HELD_CONFIRMATION_REVIEW_REASON]
    return replace(
        item,
        status="needs_review",
        review_reason=" | ".join(reason for reason in reasons if reason),
        review_fields=list(dict.fromkeys([*item.review_fields, "category"])),
    )


def _amount_str(value: object) -> str | None:
    """Coerce a Claude amount field to the str safe_decimal expects, or None."""
    if value is None:
        return None
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float)):
        return str(value)
    return None
