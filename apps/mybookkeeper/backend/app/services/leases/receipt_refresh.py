"""Keep an unsent receipt on the lease and period of the house its payment is filed under."""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.transaction import Transaction
from app.repositories.leases import pending_rent_receipt_repo
from app.repositories.properties import property_repo
from app.services.leases.receipt_period_resolver import resolve_lease_and_period


async def assert_house_can_change(
    db: AsyncSession, *, txn: Transaction, organization_id: uuid.UUID,
) -> None:
    """Refuse to re-place a payment whose receipt is sending or sent.

    The one guard every re-placement path uses (an edit, a house pick, a split). It
    locks the receipt row, so a send claiming it waits for the re-placement to commit.
    """
    receipt = await pending_rent_receipt_repo.get_by_transaction_id(
        db, txn.id, organization_id, for_update=True,
    )
    if receipt is None or receipt.status not in ("sending", "sent"):
        return
    house = await property_repo.get_by_id(db, txn.property_id, organization_id) if txn.property_id else None
    raise ValueError(
        f"This payment's receipt was already sent for {house.name if house else 'another house'}; "
        "its house can no longer change"
    )


async def refresh_open_receipt(
    db: AsyncSession, *, txn: Transaction, user_id: uuid.UUID, organization_id: uuid.UUID,
) -> None:
    """Re-resolve an attributed payment's unsent receipt after the payment was re-placed.

    The receipt's lease and period are fixed when it is created, while the address
    and the lease the PDF is filed under follow the transaction's current house, so
    a re-placed payment would otherwise name one house and another house's period.
    The write is conditional on the receipt still being pending, so a receipt that
    is sending or sent keeps what it was sent with.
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
    await pending_rent_receipt_repo.set_lease_and_period_if_pending(
        db, receipt_id=receipt.id, organization_id=organization_id,
        signed_lease_id=lease_id, period_start_date=start, period_end_date=end,
    )
