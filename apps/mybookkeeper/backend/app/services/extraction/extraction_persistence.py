"""Shared persistence logic for saving extracted documents from both upload and email paths."""
import logging
import re
import uuid
from dataclasses import replace
from typing import cast

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.parsers import safe_date, safe_decimal
from app.core.tags import TRANSACTION_TYPE_INCOME
from app.core.transaction_statuses import COUNTED_STATUS, UNVERIFIED_STATUS
from app.core.trusted_email_senders import is_trusted_sender
from app.mappers.booking_statement_mapper import build_booking_statement_from_line_item
from app.mappers.document_type_mapper import has_recordable_expense, normalize_document_type
from app.mappers.extraction_mapper import sanitize_extraction_tags
from app.mappers.transaction_mapper import build_transaction_from_extraction_data
from app.models.documents.document import Document
from app.models.email.email_types import Attachment
from app.models.email.proof_candidate import ProofCandidate
from app.models.extraction.email_extraction_outcome import EmailExtractionOutcome
from app.models.extraction.extraction import Extraction
from app.models.extraction.extraction_types import ExtractionData, ExtractionResult
from app.repositories import (
    document_repo,
    extraction_repo,
    processed_email_repo,
    usage_log_repo,
)
from app.services.documents.document_mime_constants import EMAIL_FILE_TYPE
from app.services.documents.document_mime_type import stored_document_mime_type
from app.services.documents.document_query_service import _extract_renderable_from_eml
from app.services.extraction.dedup_resolution_service import resolve_and_link
from app.services.extraction.dedup_service import evaluate_dedup
from app.services.extraction.email_payment_proof_service import record_email_payment_proofs
from app.services.extraction.filing_suggestion_service import suggest_filing
from app.services.extraction.property_matcher_service import resolve_property_id
from app.services.extraction.utility_account_service import sender_domain_from_email
from app.services.transactions.attribution_service import maybe_attribute_payment
from app.services.transactions.booking_statement_recorder import record_booking_statement

logger = logging.getLogger(__name__)


async def save_email_extraction(
    *,
    message_id: str,
    subject: str | None,
    result: ExtractionResult,
    source_att: Attachment | None,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    db: AsyncSession,
    sender_email: str | None = None,
) -> EmailExtractionOutcome:
    """Persist extracted documents from an email.

    Returns an :class:`EmailExtractionOutcome` carrying the number of records
    created and, when zero were created, a human-readable reason so the Sync
    Sessions UI can explain why a successfully-synced email produced no
    transactions.

    Shared extraction logic (tag sanitization, property matching, dedup)
    is delegated to helper functions. Email-specific concerns (message dedup,
    low-confidence skip, .eml unwrapping, source="email") are handled here.

    A dated, nonzero item that is booked, or dropped as a duplicate, also gets
    an email payment proof. Proofs never change what is booked.

    Invariant: a document carrying a valid transaction_date AND a positive
    amount is a real expense and must never be silently dropped — not by the
    payment-confirmation skip, not by the low-confidence skip. Utility
    "bill ready" / "Auto Pay" notifications that state an amount due flow
    through as a ``utilities`` expense.
    """
    documents_data: list[ExtractionData] = result.get("data", [])
    tokens: int = result.get("tokens", 0)
    logger.info(
        "Saving %d extracted document(s) from message %s",
        len(documents_data), message_id,
    )

    await processed_email_repo.upsert(db, message_id, organization_id, user_id, subject)
    await usage_log_repo.create(
        db, organization_id, user_id, "email", tokens,
        input_tokens=result.get("input_tokens", 0),
        output_tokens=result.get("output_tokens", 0),
        model_name=result.get("model_name"),
    )

    file_content, file_name, file_mime_type = _resolve_attachment_content(source_att)

    # Email body extractions: use subject as file_name for traceability
    is_email_body = source_att is None and subject
    if is_email_body and not file_name:
        file_name = subject

    # Extraction record is created on the first non-skipped, non-duplicate doc
    ext_confidence = documents_data[0].get("confidence") if documents_data else None
    ext_doc_type = normalize_document_type(
        documents_data[0].get("document_type", "invoice") if documents_data else "invoice",
        documents_data[0] if documents_data else None,
    )

    records_added = 0
    ext_record: Extraction | None = None
    skip_reason: str | None = None
    proof_candidates: list[ProofCandidate] = []

    # Payment confirmations: skip entirely — they duplicate the original invoice.
    # Two carve-outs prevent silently dropping real money:
    #   1. Peer-to-peer transfers (Zelle/Venmo/Cash App/PayPal etc.) ARE the
    #      source of truth for rent income, not duplicates.
    #   2. Any document carrying a valid date + positive amount is a real
    #      expense record (a utility "bill ready" / "Auto Pay $111.11"
    #      notification is the ONLY record of that charge — no paper invoice
    #      will ever arrive). The "payment confirmation" framing must not drop
    #      a batch that contains a recordable amount.
    has_p2p = any(_looks_like_p2p_payment(d) for d in documents_data)
    has_recordable_amount = any(has_recordable_expense(d) for d in documents_data)
    if not has_p2p and not has_recordable_amount and (
        ext_doc_type == "payment_confirmation" or _is_payment_confirmation(documents_data)
    ):
        logger.warning(
            "Skipping payment confirmation email — no recordable amount "
            "(message_id=%s)",
            message_id,
        )
        return EmailExtractionOutcome(
            records_added=0,
            skip_reason="Payment confirmation / notification — no amount to record",
        )

    for data in documents_data:
        doc_tags = sanitize_extraction_tags(data.get("tags"))

        if data.get("confidence") == "low" and (
            not doc_tags or doc_tags == ["uncategorized"]
        ) and not has_recordable_expense(data):
            logger.warning(
                "Skipping document: low confidence + uncategorized + no amount "
                "(vendor=%r)",
                data.get("vendor"),
            )
            skip_reason = skip_reason or "Low confidence and no recognizable category"
            continue

        property_id = await resolve_property_id(
            data.get("address"), None, organization_id, db,
            user_id=user_id, tags=doc_tags,
            # An email's address only picks a property already on file.
            allow_create=False,
            account_number=data.get("account_number"),
            sender_domain=sender_domain_from_email(sender_email),
        )

        vendor = data.get("vendor")
        doc_date = safe_date(data.get("date"))
        amount = safe_decimal(data.get("amount"))
        doc_type = normalize_document_type(data.get("document_type", "invoice"), data)
        raw_payer = data.get("payer_name")

        decision = await evaluate_dedup(
            db,
            organization_id=organization_id,
            vendor=vendor,
            doc_date=doc_date,
            amount=amount,
            line_items=data.get("line_items"),
            property_id=property_id,
            file_type="email",
            new_document_type=doc_type,
            payer_name=raw_payer if isinstance(raw_payer, str) else None,
        )

        if decision.action == "skip":
            if doc_date and amount is not None and abs(amount) > 0:
                proof_candidates.append(ProofCandidate(
                    data=data, doc_date=doc_date, amount=amount, tags=doc_tags, property_id=property_id,
                    extraction_id=ext_record.id if ext_record else None,
                    duplicate_of_transaction_id=(
                        decision.existing_transaction.id if decision.existing_transaction else None
                    ),
                ))
            skip_reason = skip_reason or "Duplicate of an already-imported document"
            continue

        doc = Document(
            organization_id=organization_id,
            user_id=user_id,
            property_id=property_id,
            email_message_id=message_id,
            file_name=file_name,
            file_type=EMAIL_FILE_TYPE,
            document_type=doc_type,
            file_content=file_content,
            file_mime_type=file_mime_type,
            source="email",
            status="completed",
        )
        await document_repo.create(db, doc)
        records_added += 1

        # Create Extraction record on first created doc
        if ext_record is None:
            ext_record = Extraction(
                document_id=doc.id,
                organization_id=organization_id,
                user_id=user_id,
                status="completed",
                raw_response=dict(result),
                confidence=ext_confidence,
                document_type=ext_doc_type or "invoice",
                tokens_used=tokens,
            )
            await extraction_repo.create(db, ext_record)

        # Create Transaction via dedup resolution
        if not (doc_date and amount is not None and abs(amount) > 0):
            # A Document was created but no Transaction — Claude returned no
            # usable date/amount. Record why so the email isn't a silent no-op.
            skip_reason = skip_reason or (
                "No amount or date found — saved as a document only, "
                "no transaction created"
            )
        if doc_date and amount is not None and abs(amount) > 0:
            filing = await suggest_filing(
                db, data,
                organization_id=organization_id, tags=doc_tags, property_id=property_id,
                count_rule_use=True,
            )
            category, property_id = filing.category, filing.property_id
            proof_candidates.append(ProofCandidate(
                data=data, doc_date=doc_date, amount=amount, tags=filing.tags, property_id=property_id,
                document_id=doc.id,
                extraction_id=ext_record.id if ext_record else None,
                filing=filing,
            ))
            txn = build_transaction_from_extraction_data(
                data,
                organization_id=organization_id,
                user_id=user_id,
                property_id=property_id,
                extraction_id=ext_record.id if ext_record else None,
                doc_date=doc_date,
                amount=amount,
                vendor=vendor,
                category=category,
                tags=filing.tags,
                txn_type=filing.txn_type,
                activity_id=filing.activity_id,
            )

            # Income is never booked on an email's word, body or attachment:
            # anyone can send one, and the From header is the sender's claim. It
            # waits for the host, or for the bank to report the same money
            # (``attribution_service.confirm_income_by_bank``).
            #
            # Expenses in an email body (no PDF attachment) are less reliable —
            # mark them "unverified" so users review them. Two exemptions land
            # the expense directly on the dashboard:
            #   - Trusted payment senders (Airbnb, Zelle, etc.).
            #   - Utility / recurring-service bills (Constellation, CenterPoint,
            #     City of Houston Water, AT&T, etc.): a "bill ready" / "Auto Pay"
            #     notification with a stated amount IS the record of that
            #     expense. Leaving it "unverified" hides it from dashboard and
            #     analytics totals (status=="approved" filter) — the exact
            #     silent-drop the user reported. These are recurring, low-
            #     ambiguity charges, so surface them.
            if txn.transaction_type == TRANSACTION_TYPE_INCOME or (
                is_email_body
                and not is_trusted_sender(sender_email)
                and category != "utilities"
            ):
                txn.status = UNVERIFIED_STATUS

            replaced = decision.existing_transaction if decision.action == "replace" else None
            if replaced and replaced.status == COUNTED_STATUS and (
                txn.status != COUNTED_STATUS or txn.transaction_type != replaced.transaction_type
            ):
                # A row still waiting, or money going the other way, must not take
                # a counted row's place.
                decision = replace(
                    decision, action="review",
                    reason="Same amount as a transaction already counted, which an email can't replace",
                )

            surviving = await resolve_and_link(
                db, decision, txn, doc.id, ext_record.id if ext_record else None,
            )

            if surviving:
                # Attribution — attempt to link this payment to a tenant
                payer_name = data.get("payer_name")
                payer_handle = data.get("payer_handle")
                is_airbnb_payout = _is_airbnb_payout(data)
                if payer_name or is_airbnb_payout:
                    await maybe_attribute_payment(
                        db,
                        txn=surviving,
                        payer_name=payer_name if isinstance(payer_name, str) else None,
                        organization_id=organization_id,
                        user_id=user_id,
                        payer_confirmed_by_bank=False,
                        is_airbnb_payout=is_airbnb_payout,
                        payer_handle=payer_handle if isinstance(payer_handle, str) else None,
                    )

                for li in (data.get("line_items") or []):
                    if not isinstance(li, dict):
                        continue
                    bs = build_booking_statement_from_line_item(
                        li, organization_id, property_id, surviving.id,
                    )
                    if bs:
                        await record_booking_statement(db, bs)

    await record_email_payment_proofs(
        db, proof_candidates,
        organization_id=organization_id, user_id=user_id,
        email_message_id=message_id, sender_email=sender_email,
    )

    return EmailExtractionOutcome(
        records_added=records_added,
        skip_reason=skip_reason if records_added == 0 else None,
    )


_PAYMENT_CONFIRMATION_PATTERNS = re.compile(
    r"payment\s+(accepted|received|processed|confirmed|confirmation)"
    r"|thank\s+you\s+for\s+your\s+payment"
    r"|payment\s+has\s+been\s+(applied|posted)",
    re.IGNORECASE,
)

# Peer-to-peer money transfer notifications. These emails ARE the source of
# truth for rent income — they must NEVER be silently dropped as
# "payment_confirmation duplicates of an invoice", because there is no
# invoice. Defense-in-depth: even if Claude mis-classifies, the presence of
# a payer_name + non-zero amount + a P2P-platform vendor short-circuits the
# skip.
_P2P_PLATFORM_VENDORS = frozenset({
    "zelle", "venmo", "cash app", "cashapp", "paypal", "apple pay", "google pay",
})


def _looks_like_p2p_payment(data: dict) -> bool:
    """Return True if the extraction looks like a peer-to-peer transfer.

    P2P payments have a real payer (not the host) AND a real amount AND a
    P2P-platform vendor. They must bypass the payment_confirmation skip path.
    """
    payer = (data.get("payer_name") or "").strip()
    if not payer:
        return False
    amount_raw = data.get("amount")
    try:
        if amount_raw is None or float(str(amount_raw)) <= 0:
            return False
    except (TypeError, ValueError):
        return False
    vendor = (data.get("vendor") or "").strip().lower()
    return any(platform in vendor for platform in _P2P_PLATFORM_VENDORS)


def _is_payment_confirmation(documents_data: list) -> bool:
    """Detect payment confirmations from extraction data as a fallback.

    Checks if any extracted item has a document_type of 'payment_confirmation'
    or if the description/vendor text matches common payment confirmation patterns.
    Peer-to-peer transfers are explicitly excluded — see _looks_like_p2p_payment.
    """
    for data in documents_data:
        if _looks_like_p2p_payment(data):
            continue
        if data.get("document_type") == "payment_confirmation":
            return True
        desc = data.get("description") or ""
        vendor = data.get("vendor") or ""
        combined = f"{vendor} {desc}"
        if _PAYMENT_CONFIRMATION_PATTERNS.search(combined):
            return True
    return False


def _resolve_attachment_content(
    source_att: Attachment | None,
) -> tuple[bytes | None, str | None, str | None]:
    """Extract file content from an attachment, unwrapping .eml if needed.

    The type is sniffed from the bytes; the attachment header is the sender's claim.
    """
    if not source_att:
        return None, None, None

    att: Attachment = source_att
    if att.get("filename", "").lower().endswith(".eml"):
        inner = _extract_renderable_from_eml(att["data"])
        if inner:
            att = cast(Attachment, inner)

    return att["data"], att.get("filename"), stored_document_mime_type(att["data"], EMAIL_FILE_TYPE)


def _is_airbnb_payout(data: ExtractionData) -> bool:
    """Return True if the extraction is an Airbnb booking payout.

    Airbnb payout emails have the platform itself as the sender, so the
    extraction prompt deliberately leaves ``payer_name`` null (see
    ``prompts/base_prompt.py``). The original design keyed off a
    ``gmail_labels`` signal, but the email worker never attached labels to the
    extraction data — so this path was dead and Airbnb payouts were never
    attributed. Detect from the structured extraction itself instead of the
    user's Gmail label hygiene: the booking channel is Airbnb and the row is
    platform-payout / rental-revenue shaped (which excludes P2P transfers like
    Cash App / Venmo, whose ``channel`` is null).
    """
    def _norm(key: str) -> str:
        # Claude output is untrusted — a non-string here must degrade to
        # "not an Airbnb payout", never crash the email's persistence.
        value = data.get(key)
        return value.strip().lower() if isinstance(value, str) else ""

    if _norm("channel") != "airbnb":
        return False
    return _norm("category") == "rental_revenue" or _norm("payment_method") == "platform_payout"
