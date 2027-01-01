"""Writes the proofs of the items read from one email.

Booking is what counts today, so a proof that can't be written must not undo it
or hold the email back. Each proof is written in its own savepoint; a failure
rolls back that proof alone and is logged at ERROR (which reaches Sentry) with
the message and document ids needed to rebuild it.
"""
import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.email_payment_proof_identity import proof_identity
from app.mappers.email_payment_proof_mapper import build_email_payment_proof
from app.models.email.email_payment_proof import EmailPaymentProof
from app.models.email.proof_candidate import ProofCandidate
from app.repositories import email_payment_proof_repo
from app.services.extraction.filing_suggestion_service import suggest_filing
from app.services.extraction.utility_account_service import sender_domain_from_email

logger = logging.getLogger(__name__)


async def record_email_payment_proofs(
    db: AsyncSession,
    candidates: list[ProofCandidate],
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    email_message_id: str,
    sender_email: str | None,
) -> None:
    # A booking write that is still pending must fail as itself, not as a proof.
    await db.flush()
    for candidate in candidates:
        try:
            async with db.begin_nested():
                await _record(
                    db, candidate,
                    organization_id=organization_id, user_id=user_id,
                    email_message_id=email_message_id, sender_email=sender_email,
                )
        except Exception:
            logger.error(
                "Email payment proof not written (message_id=%s, document_id=%s, organization_id=%s)",
                email_message_id, candidate.document_id, organization_id,
                exc_info=True,
            )


async def _record(
    db: AsyncSession,
    candidate: ProofCandidate,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    email_message_id: str,
    sender_email: str | None,
) -> None:
    filing = candidate.filing or await suggest_filing(
        db, candidate.data,
        organization_id=organization_id,
        tags=candidate.tags,
        property_id=candidate.property_id,
        count_rule_use=False,
    )
    proof = build_email_payment_proof(
        candidate, filing,
        organization_id=organization_id,
        user_id=user_id,
        email_message_id=email_message_id,
        sender_domain=sender_domain_from_email(sender_email),
    )
    if candidate.duplicate_of_transaction_id and await _already_proven(
        db, proof, transaction_id=candidate.duplicate_of_transaction_id,
    ):
        return
    await email_payment_proof_repo.create(db, proof)


async def _already_proven(db: AsyncSession, proof: EmailPaymentProof, *, transaction_id: uuid.UUID) -> bool:
    """Whether the row the item duplicates has a proof of this payment from the same payer or vendor.

    Dedup can drop one vendor's document for another's row, so the row alone
    doesn't say two proofs are the same payment.
    """
    identity = proof_identity(payer_name=proof.payer_name, vendor=proof.vendor)
    if identity is None:
        return False
    earlier = await email_payment_proof_repo.list_for_row_payment(
        db,
        organization_id=proof.organization_id,
        transaction_id=transaction_id,
        amount=proof.amount,
        transaction_date=proof.transaction_date,
        direction=proof.direction,
    )
    return any(proof_identity(payer_name=p.payer_name, vendor=p.vendor) == identity for p in earlier)
