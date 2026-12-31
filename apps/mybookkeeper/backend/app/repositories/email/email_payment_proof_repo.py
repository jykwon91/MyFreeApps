import uuid
from collections.abc import Sequence
from datetime import date
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.email.email_payment_proof import EmailPaymentProof
from app.models.transactions.transaction_document import TransactionDocument


async def create(db: AsyncSession, proof: EmailPaymentProof) -> EmailPaymentProof:
    db.add(proof)
    await db.flush()
    return proof


async def list_for_row_payment(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    transaction_id: uuid.UUID,
    amount: Decimal,
    transaction_date: date,
    direction: str,
) -> Sequence[EmailPaymentProof]:
    """The row's proofs of this amount, date and direction: booked on it, or earlier duplicates of it."""
    documents_of_transaction = select(TransactionDocument.document_id).where(
        TransactionDocument.transaction_id == transaction_id,
    )
    result = await db.execute(
        select(EmailPaymentProof)
        .where(
            EmailPaymentProof.organization_id == organization_id,
            EmailPaymentProof.amount == amount,
            EmailPaymentProof.transaction_date == transaction_date,
            EmailPaymentProof.direction == direction,
            or_(
                EmailPaymentProof.duplicate_of_transaction_id == transaction_id,
                EmailPaymentProof.document_id.in_(documents_of_transaction),
            ),
        )
    )
    return result.scalars().all()
