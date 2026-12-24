"""Keep an unsent receipt on the lease and period of the house its payment is filed under."""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.transaction import Transaction
from app.repositories.leases import pending_rent_receipt_repo
from app.services.leases.receipt_period_resolver import resolve_lease_and_period


async def refresh_open_receipt(
    db: AsyncSession, *, txn: Transaction, user_id: uuid.UUID, organization_id: uuid.UUID,
) -> None:
    """Re-resolve an attributed payment's unsent receipt after the payment was re-placed.

    The receipt's lease and period are fixed when it is created, while the address
    and the lease the PDF is filed under follow the transaction's current house, so
    a re-placed payment would otherwise name one house and another house's period.
    A receipt that is sending or sent is left alone.
    """
    if txn.applicant_id is None:
        return
    receipt = await pending_rent_receipt_repo.get_by_transaction_id(db, txn.id, organization_id)
    if receipt is None or receipt.status != "pending":
        return
    lease_id, start, end = await resolve_lease_and_period(
        db, user_id=user_id, organization_id=organization_id, applicant_id=txn.applicant_id,
        txn_date=txn.transaction_date, property_id=txn.property_id,
    )
    receipt.signed_lease_id = lease_id
    receipt.period_start_date = start
    receipt.period_end_date = end
