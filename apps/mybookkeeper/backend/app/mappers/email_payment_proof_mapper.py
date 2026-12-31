"""Builds an EmailPaymentProof from one item read from an email. Pure."""
import uuid
from datetime import datetime
from decimal import Decimal

from app.core.document_constants import PAYMENT_CONFIRMATION_DOCUMENT_TYPE
from app.core.email_payment_proof_constants import (
    PROOF_KIND_BILL,
    PROOF_KIND_PAYMENT,
    PROOF_TEXT_MAX_LENGTH,
)
from app.mappers.extraction_mapper import extract_usage
from app.models.email.email_payment_proof import EmailPaymentProof
from app.models.email.proof_candidate import ProofCandidate
from app.models.extraction.extraction_types import ExtractionData
from app.models.extraction.filing_suggestion import FilingSuggestion

_CENTS = Decimal("0.01")


def build_email_payment_proof(
    candidate: ProofCandidate,
    filing: FilingSuggestion,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    email_message_id: str,
    sender_domain: str | None,
) -> EmailPaymentProof:
    data = candidate.data
    usage = extract_usage(data, filing.category)
    doc_date = candidate.doc_date
    return EmailPaymentProof(
        organization_id=organization_id,
        user_id=user_id,
        document_id=candidate.document_id,
        extraction_id=candidate.extraction_id,
        duplicate_of_transaction_id=candidate.duplicate_of_transaction_id,
        email_message_id=email_message_id,
        amount=abs(candidate.amount).quantize(_CENTS),
        transaction_date=doc_date.date() if isinstance(doc_date, datetime) else doc_date,
        direction=filing.txn_type,
        proof_kind=_proof_kind(data, filing.txn_type),
        vendor=_text(data.get("vendor")),
        payer_name=_text(data.get("payer_name")),
        payer_handle=_text(data.get("payer_handle")),
        sender_domain=_text(sender_domain),
        category=filing.category,
        property_id=filing.property_id,
        usage_quantity=usage.quantity,
        usage_unit=usage.unit,
        service_period_start=usage.period_start,
        service_period_end=usage.period_end,
    )


def _proof_kind(data: ExtractionData, txn_type: str) -> str:
    """A payment if the email says money moved (received, sent by someone, or confirmed)."""
    money_moved = (
        txn_type == "income"
        or _text(data.get("payer_name")) is not None
        or _text(data.get("payer_handle")) is not None
        or data.get("document_type") == PAYMENT_CONFIRMATION_DOCUMENT_TYPE
    )
    return PROOF_KIND_PAYMENT if money_moved else PROOF_KIND_BILL


def _text(value: object) -> str | None:
    """A non-blank string cut to the column; Claude output is untrusted."""
    if not isinstance(value, str) or not value.strip():
        return None
    return value.strip()[:PROOF_TEXT_MAX_LENGTH]
