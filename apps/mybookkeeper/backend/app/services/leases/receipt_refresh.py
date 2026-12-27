"""Keep an unsent receipt on the lease and period of the house its payment is filed under."""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.leases.pending_rent_receipt import PendingRentReceipt
from app.models.transactions.transaction import Transaction
from app.repositories.leases import pending_rent_receipt_repo
from app.repositories import transaction_repo
from app.services.leases.receipt_period_resolver import resolve_lease_and_period


async def refresh_open_receipt(
    db: AsyncSession, *, txn: Transaction, user_id: uuid.UUID, organization_id: uuid.UUID,
) -> None:
    """Re-resolve an attributed payment's unsent receipt after the payment was re-placed.

    The receipt's lease and period are fixed when it is created, while the address
    and the lease the PDF is filed under follow the transaction's current house, so
    a re-placed payment would otherwise name one house and another house's period. The
    receipt's tenant follows the payment's too, in the same write.
    A receipt that is sending or sent is the record of what was sent and stays as it
    is. The receipt row is read under its lock, so a send claiming it waits for this
    write, and the write itself is conditional on the receipt still being pending.
    """
    if txn.applicant_id is None:
        return
    receipt = await pending_rent_receipt_repo.get_by_transaction_id(
        db, txn.id, organization_id, for_update=True,
    )
    if receipt is None or receipt.status != "pending":
        return
    lease_id, start, end = await resolve_lease_and_period(
        db, user_id=user_id, organization_id=organization_id, applicant_id=txn.applicant_id,
        txn_date=txn.transaction_date, property_id=txn.property_id,
    )
    await pending_rent_receipt_repo.set_applicant_lease_and_period_if_pending(
        db, receipt_id=receipt.id, organization_id=organization_id, applicant_id=txn.applicant_id,
        signed_lease_id=lease_id, period_start_date=start, period_end_date=end,
    )


async def refresh_open_receipts_of(
    db: AsyncSession, *, transaction_ids: list[uuid.UUID], organization_id: uuid.UUID,
) -> None:
    """``refresh_open_receipt`` for payments a bulk write re-placed; the rows are locked first, as an edit locks its row."""
    for txn in await transaction_repo.lock_live_transactions(db, transaction_ids, organization_id):
        await refresh_open_receipt(db, txn=txn, user_id=txn.user_id, organization_id=organization_id)


async def realign_claimed_receipt(
    db: AsyncSession, *, txn: Transaction, claimed: PendingRentReceipt, user_id: uuid.UUID, organization_id: uuid.UUID,
) -> bool:
    """Make a receipt this send just claimed match the payment as it is filed now; True if it moved to another lease.

    An edit made while the receipt was sending (or by a path that never refreshes) leaves the
    row on the old house's lease, and releasing a claim does not re-resolve it. Only the
    receipt row is locked here; the payment is read as committed (locking it too would take
    the two locks in the opposite order to an edit, which locks the payment, then the receipt).
    """
    if txn.applicant_id is None:
        return False
    lease_id, start, end = await resolve_lease_and_period(
        db, user_id=user_id, organization_id=organization_id, applicant_id=txn.applicant_id,
        txn_date=txn.transaction_date, property_id=txn.property_id,
    )
    if lease_id == claimed.signed_lease_id:
        return False
    moved_off_a_lease = claimed.signed_lease_id is not None
    await pending_rent_receipt_repo.set_lease_and_period_if_claimed(
        db, receipt_id=claimed.id, organization_id=organization_id, send_message_id=claimed.send_message_id or "",
        signed_lease_id=lease_id, period_start_date=start, period_end_date=end,
    )
    # A receipt queued before any lease existed just gains one; it is not the house moving.
    return moved_off_a_lease
