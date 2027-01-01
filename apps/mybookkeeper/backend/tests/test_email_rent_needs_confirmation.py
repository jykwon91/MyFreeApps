"""Rent read from an email is only proposed; rent the bank reports files itself.

An email says who paid in words its sender chose, so a payer name or remembered
alias there puts the tenant on a Payment Review card and nothing more: the
payment is not approved, not on the tenant's ledger, not receipted, and no
alias is learned. The bank's own description of a synced payment still files it.
An email's address also never creates a property.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.email.email_types import Attachment
from app.models.leases.pending_rent_receipt import PendingRentReceipt
from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.transactions.payer_alias import PayerAlias
from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.rent import rent_charge_repo
from app.repositories.transactions import payer_alias_repo
from app.schemas.plaid.wire.plaid_wire_transaction import PlaidWireTransaction
from app.services.extraction.extraction_persistence import save_email_extraction
from app.services.transactions.duplicate_absorb import absorb_duplicates
from tests.test_plaid_rent_attribution import _batch, _connection, _income, _sync, _tenant

pytestmark = pytest.mark.asyncio

_PAID_ON = "2026-11-16"


def _zelle(payer: str, **extra: object) -> dict:
    return {
        "data": [{
            "document_type": "invoice", "date": _PAID_ON, "vendor": "Zelle", "payer_name": payer,
            "amount": "123.45", "description": f"Zelle from {payer}", "transaction_type": "income",
            "category": "rental_revenue", "tags": ["rental_revenue"], "confidence": "high", **extra,
        }],
        "tokens": 1,
    }


async def _email(
    db: AsyncSession, org: Organization, user: User, result: dict, *,
    sender: str = "alerts@zellepay.com", attachment: bool = False,
) -> None:
    source_att = Attachment(filename="receipt.pdf", content_type="application/pdf", data=b"%PDF-1.4") if attachment else None
    await save_email_extraction(
        message_id=f"msg-{uuid.uuid4()}", subject="You received money", result=result, source_att=source_att,
        organization_id=org.id, user_id=user.id, db=db, sender_email=sender,
    )
    await db.commit()


async def _all(db: AsyncSession, model: type, org: Organization) -> list:
    result = await db.execute(
        select(model).where(model.organization_id == org.id).execution_options(populate_existing=True),
    )
    return list(result.scalars().all())


async def _assert_only_proposed(db: AsyncSession, org: Organization, tenant: Applicant) -> Transaction:
    [row] = await _all(db, Transaction, org)
    assert row.status == "unverified"
    assert row.applicant_id is None
    assert row.attribution_source is None
    [card] = await _all(db, RentAttributionReviewQueue, org)
    assert (card.status, card.confidence, card.proposed_applicant_id) == ("pending", "fuzzy", tenant.id)
    assert await _all(db, PendingRentReceipt, org) == []
    assert await rent_charge_repo.list_payments_for_applicant(db, organization_id=org.id, applicant_id=tenant.id) == []
    return row


@pytest.mark.parametrize("attachment", [False, True], ids=["body", "attachment"])
@pytest.mark.parametrize("sender", ["alerts@zellepay.com", "someone@example.com"], ids=["trusted", "unknown"])
async def test_an_exact_name_in_an_email_is_only_proposed(
    db: AsyncSession, test_user: User, test_org: Organization, sender: str, attachment: bool,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")

    await _email(db, test_org, test_user, _zelle("Alex Sample"), sender=sender, attachment=attachment)

    await _assert_only_proposed(db, test_org, tenant)
    assert await _all(db, PayerAlias, test_org) == []


async def test_a_remembered_payer_in_an_email_is_only_proposed(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Parker Example")
    await payer_alias_repo.upsert(
        db, user_id=test_user.id, organization_id=test_org.id,
        payer_name="Devon Example", applicant_id=tenant.id, source="manual_link",
    )
    await db.commit()

    await _email(db, test_org, test_user, _zelle("Devon Example"))

    await _assert_only_proposed(db, test_org, tenant)
    assert len(await _all(db, PayerAlias, test_org)) == 1


@pytest.mark.parametrize("payer", ["Alex Sample", "Alex Samples"], ids=["exact", "near"])
async def test_a_name_shared_or_close_is_held_too(
    db: AsyncSession, test_user: User, test_org: Organization, payer: str,
) -> None:
    await _tenant(db, test_org, test_user, "Alex Sample")
    if payer == "Alex Sample":
        await _tenant(db, test_org, test_user, "Alex Sample")

    await _email(db, test_org, test_user, _zelle(payer))

    [row] = await _all(db, Transaction, test_org)
    assert (row.status, row.applicant_id) == ("unverified", None)


async def test_the_bank_reporting_an_emailed_payment_files_it(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    await _email(db, test_org, test_user, _zelle("Alex Sample"))

    await _sync(db, item, _batch([_income("z1", "Zelle payment from ALEX SAMPLE 10000000001")]))

    [row] = await _all(db, Transaction, test_org)
    assert row.external_id == "z1"
    assert (row.status, row.applicant_id, row.attribution_source) == ("approved", tenant.id, "auto_exact")
    [card] = await _all(db, RentAttributionReviewQueue, test_org)
    assert card.status == "confirmed"
    [receipt] = await _all(db, PendingRentReceipt, test_org)
    assert receipt.transaction_id == row.id


async def test_a_bank_payment_naming_someone_else_does_not_approve_an_emailed_one(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    await _email(db, test_org, test_user, _zelle("Alex Sample"))

    await _sync(db, item, _batch([_income("j1", "Zelle payment from JANE STRANGER 123")]))

    rows = {r.payer_name: r for r in await _all(db, Transaction, test_org)}
    assert (rows["Alex Sample"].status, rows["Alex Sample"].applicant_id) == ("unverified", None)
    assert await rent_charge_repo.list_payments_for_applicant(
        db, organization_id=test_org.id, applicant_id=tenant.id,
    ) == []
    assert await _all(db, PendingRentReceipt, test_org) == []


async def test_an_unverified_row_never_counts_as_rent_paid(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    db.add(Transaction(
        id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
        transaction_date=_dt.date(2026, 11, 16), tax_year=2026, amount="123.45",
        transaction_type="income", category="rental_revenue", status="unverified",
        applicant_id=tenant.id, is_manual=False,
    ))
    await db.commit()

    assert await rent_charge_repo.list_payments_for_applicant(
        db, organization_id=test_org.id, applicant_id=tenant.id,
    ) == []


async def test_an_emailed_address_never_creates_a_property(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    await _email(db, test_org, test_user, _zelle("Jane Stranger", address="999 Nowhere Rd, Houston TX"))

    assert await _all(db, Property, test_org) == []
    [row] = await _all(db, Transaction, test_org)
    assert row.property_id is None


async def test_an_emailed_address_still_matches_a_property_on_file(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = Property(
        id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
        name="Example St", address="100 Example St, Houston TX",
    )
    db.add(house)
    await db.commit()

    await _email(db, test_org, test_user, _zelle("Jane Stranger", address="100 Example Street, Houston TX"))

    [row] = await _all(db, Transaction, test_org)
    assert row.property_id == house.id
    assert len(await _all(db, Property, test_org)) == 1


@pytest.mark.parametrize("bank_filed_it", [True, False], ids=["tenant_known_to_bank_row", "tenant_added_later"])
async def test_folding_a_stored_bank_copy_into_a_held_row_files_it(
    db: AsyncSession, test_user: User, test_org: Organization, bank_filed_it: bool,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample") if bank_filed_it else None
    await _sync(db, item, _batch([_income("z1", "Zelle payment from ALEX SAMPLE 10000000001")]))
    tenant = tenant or await _tenant(db, test_org, test_user, "Alex Sample")
    held = Transaction(
        id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
        transaction_date=_dt.date(2026, 11, 16), tax_year=2026, amount="123.45", vendor="Zelle",
        payer_name="Alex Sample", transaction_type="income", category="rental_revenue",
        status="unverified", is_manual=False,
    )
    db.add(held)
    db.add(RentAttributionReviewQueue(
        user_id=test_user.id, organization_id=test_org.id, transaction_id=held.id,
        proposed_applicant_id=tenant.id, confidence="fuzzy",
    ))
    await db.commit()

    await _sync(db, item, _batch())

    [row] = await rent_charge_repo.list_payments_for_applicant(
        db, organization_id=test_org.id, applicant_id=tenant.id,
    )
    assert (row.id, row.status, row.external_id) == (held.id, "approved", "z1")
    cards = await _all(db, RentAttributionReviewQueue, test_org)
    assert [c.status for c in cards if c.transaction_id == held.id] == ["confirmed"]
    assert len(await _all(db, PendingRentReceipt, test_org)) == 1


def _bank(day: int, transaction_id: str) -> PlaidWireTransaction:
    return PlaidWireTransaction(
        transaction_id=transaction_id, account_id="plaid-checking", amount=-Decimal("123.45"),
        date=_dt.date(2026, 11, day), name="Zelle payment from ALEX SAMPLE 10000000001", pending=False,
    )


def _row(org: Organization, user: User, **extra: object) -> Transaction:
    return Transaction(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, transaction_date=_dt.date(2026, 11, 16),
        tax_year=2026, amount="123.45", vendor="Zelle", transaction_type="income", is_manual=False,
        **{"category": "rental_revenue", **extra},
    )


@pytest.mark.parametrize("attachment", [False, True], ids=["body", "attachment"])
async def test_a_trusted_payment_matching_no_tenant_stays_approved(
    db: AsyncSession, test_user: User, test_org: Organization, attachment: bool,
) -> None:
    await _tenant(db, test_org, test_user, "Alex Sample")

    await _email(db, test_org, test_user, _zelle("Jane Stranger"), attachment=attachment)

    [row] = await _all(db, Transaction, test_org)
    assert row.status == "approved"


async def test_weekly_rent_emailed_then_reported_by_the_bank_is_all_filed(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")

    for day in (9, 16):
        await _email(db, test_org, test_user, _zelle("Alex Sample", date=f"2026-11-{day:02d}"))
        await _sync(db, item, _batch([_bank(day, f"w{day}")]))

    paid = await rent_charge_repo.list_payments_for_applicant(db, organization_id=test_org.id, applicant_id=tenant.id)
    assert [(r.status, r.external_id) for r in paid] == [("approved", "w9"), ("approved", "w16")]


async def test_an_earlier_dated_email_cannot_pull_a_bank_payment_out_of_the_books(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    await _sync(db, item, _batch([_bank(16, "z1")]))

    await _email(db, test_org, test_user, _zelle("Alex Sample", date="2026-11-12"), sender="someone@example.com")
    await _sync(db, item, _batch())

    [row] = await rent_charge_repo.list_payments_for_applicant(db, organization_id=test_org.id, applicant_id=tenant.id)
    assert row.status == "approved"
    assert [c.status for c in await _all(db, RentAttributionReviewQueue, test_org) if c.status == "pending"] == []


async def test_an_emailed_handle_cannot_pick_between_tenants_who_share_a_payer(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    item = await _connection(db, test_org, test_user)
    for name, handle in (("Tenant Aaa", "a@example.com"), ("Tenant Bbb", "b@example.com")):
        tenant = await _tenant(db, test_org, test_user, name)
        await payer_alias_repo.upsert(
            db, user_id=test_user.id, organization_id=test_org.id, payer_name="Devon Example",
            applicant_id=tenant.id, source="confirm", payer_handle=handle,
        )
    await db.commit()
    await _email(db, test_org, test_user, _zelle("Devon Example", payer_handle="b@example.com"))

    await _sync(db, item, _batch([_income("h1", "Zelle payment from DEVON EXAMPLE 99881")]))

    [row] = await _all(db, Transaction, test_org)
    assert (row.status, row.applicant_id) == ("unverified", None)
    assert await _all(db, PendingRentReceipt, test_org) == []


async def test_a_payout_held_as_a_possible_duplicate_is_not_approved_by_its_property(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = Property(id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id, name="H", address="1 A St")
    db.add(house)
    await db.commit()
    listing = SimpleNamespace(property_id=house.id, title="Cozy", id=uuid.uuid4())

    with patch(
        "app.services.transactions.airbnb_payout_attribution.listing_repo.list_by_channel",
        AsyncMock(return_value=[listing]),
    ):
        for amount in ("50.00", "900.00"):
            payout = _zelle("x")
            payout["data"][0].update(vendor="Airbnb", payer_name=None, channel="airbnb", amount=amount)
            await _email(db, test_org, test_user, payout, sender="someone@example.com")

    rows = {str(r.amount): r.status for r in await _all(db, Transaction, test_org)}
    assert rows["900.00"] == "needs_review"


async def test_keeping_a_held_row_files_it_as_the_rent_its_copy_was(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    keep = _row(test_org, test_user, status="unverified", category="business_income")
    linked = _row(test_org, test_user, status="approved", applicant_id=tenant.id, attribution_source="manual")
    db.add_all([keep, linked])
    await db.commit()

    await absorb_duplicates(db, keep, [linked])

    assert (keep.status, keep.category, keep.applicant_id) == ("approved", "rental_revenue", tenant.id)


async def test_keeping_a_held_row_leaves_a_personal_transfer_one(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    tenant = await _tenant(db, test_org, test_user, "Alex Sample")
    keep = _row(test_org, test_user, status="unverified")
    linked = _row(test_org, test_user, status="approved", applicant_id=tenant.id, attribution_source="manual")
    personal = _row(
        test_org, test_user, status="personal_transfer", status_before_personal_transfer="approved",
    )
    db.add_all([keep, linked, personal])
    await db.commit()

    await absorb_duplicates(db, keep, [linked, personal])

    assert keep.status == "personal_transfer"
