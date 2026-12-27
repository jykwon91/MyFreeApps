"""A committed payment with a pending receipt and two leases, on the real database, for the receipt lock tests."""
import datetime as dt
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from sqlalchemy import select

from app.models.applicants.applicant import Applicant
from app.models.leases.pending_rent_receipt import PendingRentReceipt
from app.models.leases.signed_lease import SignedLease
from app.models.transactions.transaction import Transaction
from app.repositories.leases import pending_rent_receipt_repo
from tests.transaction_postgres_support import Workspace, open_workspace

PAID = date(2026, 7, 1)
# The states past ``pending``: a receipt in one is the record of what a send did, and no re-placement rewrites it.
SETTLED = ("sending", "sent", "dismissed")


@dataclass(frozen=True)
class Seeded:
    ws: Workspace
    transaction_id: uuid.UUID
    earlier_lease: uuid.UUID
    later_lease: uuid.UUID


@asynccontextmanager
async def open_seeded(url: str) -> AsyncIterator[Seeded]:
    """A payment at the old house with a pending receipt on that house's lease (period 07-01..07-15).

    The new house has a later lease, whose period for the same payment is 07-01..07-31.
    """
    async with open_workspace(url) as ws:
        applicant_id, txn_id = uuid.uuid4(), uuid.uuid4()
        earlier, later = uuid.uuid4(), uuid.uuid4()
        async with ws.sessions() as db, db.begin():
            db.add(Applicant(
                id=applicant_id, organization_id=ws.org_id, user_id=ws.user_id, stage="lease_signed",
                legal_name="Sam Rivera", contact_email="sam@example.com",
            ))
            await db.flush()
            db.add_all([
                SignedLease(
                    id=lease_id, user_id=ws.user_id, organization_id=ws.org_id, applicant_id=applicant_id,
                    property_id=house, kind="imported", status="active", starts_on=starts, ends_on=ends,
                )
                for lease_id, house, starts, ends in (
                    (earlier, ws.old_house, date(2026, 1, 1), date(2026, 7, 15)),
                    (later, ws.new_house, date(2026, 6, 1), date(2027, 5, 31)),
                )
            ])
            db.add(Transaction(
                id=txn_id, organization_id=ws.org_id, user_id=ws.user_id, transaction_date=PAID, tax_year=2026,
                amount=Decimal("1500.00"), transaction_type="income", category="rental_revenue",
                status="approved", is_manual=False, applicant_id=applicant_id, property_id=ws.old_house,
            ))
            await db.flush()
            await pending_rent_receipt_repo.create_idempotent(
                db, user_id=ws.user_id, organization_id=ws.org_id, transaction_id=txn_id,
                applicant_id=applicant_id, signed_lease_id=earlier,
                period_start_date=date(2026, 7, 1), period_end_date=date(2026, 7, 15),
            )
        yield Seeded(ws, txn_id, earlier, later)


async def receipt_of(seeded: Seeded) -> PendingRentReceipt:
    async with seeded.ws.sessions() as db:
        return (await db.execute(
            select(PendingRentReceipt).where(PendingRentReceipt.transaction_id == seeded.transaction_id)
        )).scalar_one()


async def claim(seeded: Seeded, *, automatic: bool = False, message_id: str = "<m@x>") -> PendingRentReceipt | None:
    async with seeded.ws.sessions() as db, db.begin():
        return await pending_rent_receipt_repo.claim_for_send(
            db, transaction_id=seeded.transaction_id, organization_id=seeded.ws.org_id,
            send_message_id=message_id, sender_gmail_address="host@example.com",
            claimed_at=dt.datetime.now(dt.timezone.utc), automatic=automatic,
        )


@dataclass(frozen=True)
class SecondTenant:
    applicant_id: uuid.UUID
    lease_id: uuid.UUID


async def add_second_tenant(seeded: Seeded, *, house: uuid.UUID | None = None, ends: date = date(2026, 12, 31)) -> SecondTenant:
    """Another tenant of the workspace with one signed lease (default: at the old house, holding the payment date)."""
    ws = seeded.ws
    applicant_id, lease_id = uuid.uuid4(), uuid.uuid4()
    async with ws.sessions() as db, db.begin():
        db.add(Applicant(
            id=applicant_id, organization_id=ws.org_id, user_id=ws.user_id, stage="lease_signed",
            legal_name="Alex Kim", contact_email="alex@example.com",
        ))
        await db.flush()
        db.add(SignedLease(
            id=lease_id, user_id=ws.user_id, organization_id=ws.org_id, applicant_id=applicant_id,
            property_id=house or ws.old_house, kind="imported", status="active",
            starts_on=date(2026, 3, 1), ends_on=ends,
        ))
    return SecondTenant(applicant_id, lease_id)


async def settle(seeded: Seeded, state: str) -> None:
    """Put the seeded receipt in a state a refresh must leave alone: ``sending``, ``sent`` or ``dismissed``."""
    if state == "dismissed":
        async with seeded.ws.sessions() as db, db.begin():
            assert await pending_rent_receipt_repo.mark_dismissed_if_pending(
                db, transaction_id=seeded.transaction_id, organization_id=seeded.ws.org_id,
                dismissed_at=dt.datetime.now(dt.timezone.utc),
            )
        return
    claimed = await claim(seeded)
    assert claimed is not None
    if state == "sent":
        async with seeded.ws.sessions() as db, db.begin():
            assert await pending_rent_receipt_repo.mark_sent_if_claimed(
                db, receipt_id=claimed.id, organization_id=seeded.ws.org_id,
                send_message_id=claimed.send_message_id or "", sent_at=dt.datetime.now(dt.timezone.utc),
            )
