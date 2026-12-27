"""The pending list's ``send_blocker`` and the send's ``_load_context`` agree for 32 lease layouts, on the real database.

Each cell is a tenant's leases (houses, listings, statuses, soft deletes, another user's or org's rows), the house
the payment is filed under, and whether the list should say the tenant has a lease. Needs Postgres:
``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a database migrated with ``alembic upgrade head``.
"""
import datetime as dt
import uuid
from decimal import Decimal
from unittest.mock import patch

import pytest
from sqlalchemy import delete

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.listings.listing import Listing
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrganizationMember
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.leases import pending_rent_receipt_repo
from app.services.leases import receipt_send_service, receipt_service
from app.services.leases.exceptions import ReceiptMissingIntegrationError
from platform_shared.testing.audit_erasure import TEST_ACCOUNT_PASSWORD_HASH
from tests.transaction_postgres_support import POSTGRES_URL, open_workspace, requires_postgres

pytestmark = requires_postgres

PAID = dt.date(2026, 7, 1)
D = dt.date
# lease spec: (house, starts, ends, status, deleted, owner)
# house: "P" payment's house, "Q" other house, None, "LP" listing at P (lease.property_id NULL),
# "LQ" listing at Q, "LPdel" soft-deleted listing at P, "LX" listing of another org, "Q+LP" property Q + listing at P,
# "P+LQ" property P + listing Q
CUR = (D(2026, 1, 1), D(2026, 12, 31))
ENDED = (D(2025, 1, 1), D(2025, 12, 31))
M2M = (D(2025, 6, 1), None)
FUTURE = (D(2027, 1, 1), D(2027, 12, 31))

def L(house, term=CUR, status="active", deleted=False, owner="me"):
    return (house, term, status, deleted, owner)

CELLS = {
    "lease_at_P": ([L("P")], "P", True),
    "lease_at_Q_only": ([L("Q")], "P", False),
    "houseless_only": ([L(None)], "P", True),
    "houseless_plus_Q": ([L(None), L("Q")], "P", True),
    "houseless_plus_P": ([L(None), L("P")], "P", True),
    "ended_before_payment_at_P": ([L("P", ENDED, "ended")], "P", True),
    "ended_at_P_plus_current_Q": ([L("P", ENDED, "ended"), L("Q")], "P", True),
    "m2m_at_P": ([L("P", M2M)], "P", True),
    "m2m_at_Q": ([L("Q", M2M)], "P", False),
    "two_at_P": ([L("P", ENDED), L("P")], "P", True),
    "future_at_P": ([L("P", FUTURE)], "P", True),
    "draft_at_P": ([L("P", status="draft")], "P", True),
    "no_leases": ([], "P", False),
    "no_leases_txn_none": ([], None, False),
    "payment_property_null_Q": ([L("Q")], None, True),
    "payment_property_null_houseless": ([L(None)], None, True),
    "deleted_lease_at_P": ([L("P", deleted=True)], "P", False),
    "deleted_P_plus_Q": ([L("P", deleted=True), L("Q")], "P", False),
    "deleted_houseless_plus_Q": ([L(None, deleted=True), L("Q")], "P", False),
    "other_user_lease_at_P": ([L("P", owner="other")], "P", False),
    "other_user_houseless": ([L(None, owner="other")], "P", False),
    "other_user_P_mine_Q": ([L("P", owner="other"), L("Q")], "P", False),
    "listing_at_P": ([L("LP")], "P", True),
    "listing_at_Q": ([L("LQ")], "P", False),
    "deleted_listing_at_P": ([L("LPdel")], "P", True),
    "other_org_listing": ([L("LX")], "P", True),
    "other_org_listing_plus_Q": ([L("LX"), L("Q")], "P", True),
    "prop_Q_listing_P": ([L("Q+LP")], "P", False),
    "prop_P_listing_Q": ([L("P+LQ")], "P", True),
    "listing_Q_plus_houseless": ([L("LQ"), L(None)], "P", True),
    "tenant_null": ("TENANT_NULL", "P", None),
    "tenant_null_no_prop": ("TENANT_NULL", None, None),
}


@pytest.mark.asyncio
@pytest.mark.parametrize("cell", list(CELLS))
async def test_list_agrees_with_send(cell: str) -> None:
    leases, txn_house, expect_has = CELLS[cell]
    async with open_workspace(POSTGRES_URL or "") as ws:
        P, Q = ws.old_house, ws.new_house
        other_user, other_org = uuid.uuid4(), uuid.uuid4()
        applicant_id, txn_id = uuid.uuid4(), uuid.uuid4()
        try:
            async with ws.sessions() as db, db.begin():
                db.add(User(id=other_user, email=f"pg-{uuid.uuid4().hex[:8]}@example.com",
                            hashed_password=TEST_ACCOUNT_PASSWORD_HASH, is_active=True, is_superuser=False,
                            is_verified=True, totp_enabled=False))
                await db.flush()
                db.add(Organization(id=other_org, name="other", created_by=other_user))
                await db.flush()
                xprop = uuid.uuid4()
                db.add(Property(id=xprop, organization_id=other_org, user_id=other_user, name="X St"))
                await db.flush()
                def listing(org, user, prop, deleted=False):
                    lid = uuid.uuid4()
                    db.add(Listing(id=lid, organization_id=org, user_id=user, property_id=prop, title="t",
                                   monthly_rate=Decimal("1000"), room_type="whole_unit", slug=f"s-{lid.hex}",
                                   deleted_at=dt.datetime.now(dt.timezone.utc) if deleted else None))
                    return lid
                lists = {
                    "LP": listing(ws.org_id, ws.user_id, P), "LQ": listing(ws.org_id, ws.user_id, Q),
                    "LPdel": listing(ws.org_id, ws.user_id, P, deleted=True), "LX": listing(other_org, other_user, xprop),
                }
                await db.flush()
                db.add(Applicant(id=applicant_id, organization_id=ws.org_id, user_id=ws.user_id, stage="lease_signed",
                                 legal_name="Sam Rivera", contact_email="sam@example.com"))
                await db.flush()
                if leases != "TENANT_NULL":
                    for house, (s, e), status, deleted, owner in leases:
                        prop_id, listing_id = None, None
                        if house == "P": prop_id = P
                        elif house == "Q": prop_id = Q
                        elif house in lists: listing_id = lists[house]
                        elif house == "Q+LP": prop_id, listing_id = Q, lists["LP"]
                        elif house == "P+LQ": prop_id, listing_id = P, lists["LQ"]
                        db.add(SignedLease(
                            id=uuid.uuid4(), user_id=ws.user_id if owner == "me" else other_user,
                            organization_id=ws.org_id, applicant_id=applicant_id, property_id=prop_id,
                            listing_id=listing_id, kind="imported", status=status, starts_on=s, ends_on=e,
                            deleted_at=dt.datetime.now(dt.timezone.utc) if deleted else None,
                        ))
                db.add(Transaction(
                    id=txn_id, organization_id=ws.org_id, user_id=ws.user_id, transaction_date=PAID, tax_year=2026,
                    amount=Decimal("1500.00"), transaction_type="income", category="rental_revenue",
                    status="approved", is_manual=False,
                    applicant_id=None if leases == "TENANT_NULL" else applicant_id,
                    property_id={"P": P, None: None}[txn_house],
                ))
                await db.flush()
                await pending_rent_receipt_repo.create_idempotent(
                    db, user_id=ws.user_id, organization_id=ws.org_id, transaction_id=txn_id,
                    applicant_id=applicant_id, signed_lease_id=None,
                    period_start_date=D(2026, 7, 1), period_end_date=D(2026, 7, 31),
                )

            async with ws.sessions() as db:
                rows = await pending_rent_receipt_repo.list_open(db, ws.org_id, ws.user_id)
            assert len(rows) == 1
            list_blocker = receipt_service._to_response(
                rows[0], user_id=ws.user_id, integration=None, now=dt.datetime.now(dt.timezone.utc),
            ).send_blocker

            with patch.object(receipt_send_service, "AsyncSessionLocal", ws.sessions):
                try:
                    await receipt_send_service._load_context(
                        transaction_id=txn_id, organization_id=ws.org_id, user_id=ws.user_id,
                    )
                    send_blocker = "UNEXPECTED_OK"
                except ReceiptMissingIntegrationError:
                    send_blocker = None
                except Exception as exc:  # a blocker error
                    send_blocker = type(exc).__name__
            mapping = {None: None, "no_lease": "ReceiptMissingLeaseError",
                       "not_attributed": "ReceiptTransactionNotAttributedError"}
            assert mapping[list_blocker] == send_blocker, (cell, list_blocker, send_blocker)
            if expect_has is not None:
                assert rows[0].has_lease is expect_has, cell
        finally:
            async with ws.sessions() as db, db.begin():
                await db.execute(delete(SignedLease).where(SignedLease.organization_id == ws.org_id))
                await db.execute(delete(Organization).where(Organization.id == other_org))
                await db.execute(delete(OrganizationMember).where(OrganizationMember.user_id == other_user))
                await db.execute(delete(User).where(User.id == other_user))
